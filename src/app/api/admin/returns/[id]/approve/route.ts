import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { connectToDatabase } from "@/lib/db";
import { logger } from "@/lib/logger";
import { requireRole } from "@/lib/rbac";
import { adminReturnActionSchema } from "@/lib/validators/orders";
import { ReturnRequest } from "@/models";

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

    if (doc.status !== "requested") {
      return apiError(
        "BUSINESS_RULE_ERROR",
        `Return request cannot be approved from status "${doc.status}".`,
        422,
        auth.requestId
      );
    }

    const beforeStatus = doc.status;
    doc.status = "approved";
    doc.approvedBy = auth.session.userId;
    doc.approvedAt = new Date();
    if (input.notes) doc.adminNotes = input.notes;
    await doc.save();

    await recordAuditLog({
      actorUserId: auth.session.userId,
      actorRole: auth.session.role,
      action: "return.approved",
      entityType: "return_request",
      entityId: doc._id.toString(),
      requestId: auth.requestId,
      summary: `Approved return request for order ${doc.orderNumber}`,
      before: { status: beforeStatus },
      after: { status: doc.status },
    });

    logger.info(
      {
        event: "return_approved",
        orderNumber: doc.orderNumber,
        returnRequestId: doc._id.toString(),
        actorRole: auth.session.role,
        requestId: auth.requestId,
      },
      "Return request approved"
    );

    return apiJson({
      id: doc._id.toString(),
      orderNumber: doc.orderNumber,
      status: doc.status,
      approvedAt: doc.approvedAt.toISOString(),
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
