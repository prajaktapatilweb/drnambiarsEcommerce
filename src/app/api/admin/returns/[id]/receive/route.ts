import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { connectToDatabase } from "@/lib/db";
import { queueReturnReceivedEmail } from "@/lib/email-notifications";
import { logger } from "@/lib/logger";
import { requireRole } from "@/lib/rbac";
import { adminReturnActionSchema } from "@/lib/validators/orders";
import { Order, ReturnRequest, User } from "@/models";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(
    req,
    "super_admin",
    "store_admin",
    "order_shipping_staff"
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid return request ID.", 400, auth.requestId);
  }

  try {
    const rawBody: unknown = await req.json().catch(() => ({}));
    const input = adminReturnActionSchema.parse(rawBody);

    await connectToDatabase();
    const doc = await ReturnRequest.findById(id);
    if (!doc) {
      return apiError("NOT_FOUND", "Return request not found.", 404, auth.requestId);
    }

    if (doc.status !== "approved") {
      return apiError(
        "BUSINESS_RULE_ERROR",
        `Return request must be "approved" before marking received (current: "${doc.status}").`,
        422,
        auth.requestId
      );
    }

    const beforeStatus = doc.status;
    doc.status = "received";
    doc.receivedBy = auth.session.userId;
    doc.receivedAt = new Date();
    if (input.notes) doc.adminNotes = input.notes;
    await doc.save();

    await Order.updateOne(
      { _id: doc.orderId },
      { $set: { orderStatus: "returned", fulfilmentStatus: "returned" } }
    );

    const [order, user] = await Promise.all([
      Order.findById(doc.orderId)
        .select({ shippingAddressSnapshot: 1 })
        .lean(),
      User.findById(doc.userId).select({ email: 1, name: 1 }).lean(),
    ]);

    if (user?.email) {
      void queueReturnReceivedEmail({
        to: user.email,
        customerName: user.name || order?.shippingAddressSnapshot.recipient || "Customer",
        orderNumber: doc.orderNumber,
        orderId: doc.orderId.toString(),
      });
    }

    await recordAuditLog({
      actorUserId: auth.session.userId,
      actorRole: auth.session.role,
      action: "return.received",
      entityType: "return_request",
      entityId: doc._id.toString(),
      requestId: auth.requestId,
      summary: `Marked return received for order ${doc.orderNumber}`,
      before: { status: beforeStatus },
      after: { status: doc.status },
    });

    logger.info(
      {
        event: "return_received",
        orderNumber: doc.orderNumber,
        returnRequestId: doc._id.toString(),
        actorRole: auth.session.role,
        requestId: auth.requestId,
      },
      "Return parcel marked received and email queued"
    );

    return apiJson({
      id: doc._id.toString(),
      orderNumber: doc.orderNumber,
      status: doc.status,
      receivedAt: doc.receivedAt.toISOString(),
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
