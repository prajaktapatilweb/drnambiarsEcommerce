import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  createRequestId,
  handleRouteError,
} from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { connectToDatabase } from "@/lib/db";
import { logger } from "@/lib/logger";
import { getReturnWindowDays, isOrderReturnEligible } from "@/lib/orders";
import { requireOwnership } from "@/lib/rbac";
import { returnRequestInputSchema } from "@/lib/validators/orders";
import { Order, ReturnRequest, Shipment } from "@/models";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const requestId = createRequestId(req);
  const { orderNumber } = await context.params;
  const normalized = orderNumber.trim();
  if (!normalized || normalized.length > 64) {
    return apiError("VALIDATION_ERROR", "Invalid order number.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const order = await Order.findOne({ orderNumber: normalized });
    if (!order) {
      return apiError("NOT_FOUND", "Order not found.", 404, requestId);
    }

    const ownership = await requireOwnership(req, order.userId.toString());
    if (!ownership.ok) return ownership.response;

    const existingReq = await ReturnRequest.findOne({
      orderId: order._id,
      status: { $ne: "rejected" },
    }).lean();
    if (existingReq || order.returnRequestedAt) {
      return apiError(
        "CONFLICT",
        "A return request has already been submitted for this order.",
        409,
        requestId
      );
    }

    const rawBody: unknown = await req.json();
    const input = returnRequestInputSchema.parse(rawBody);

    const shipment = await Shipment.findOne({ orderId: order._id })
      .select({ deliveredAt: 1 })
      .lean();
    const returnWindowDays = getReturnWindowDays();
    const eligibility = isOrderReturnEligible({
      orderStatus: order.orderStatus,
      fulfilmentStatus: order.fulfilmentStatus,
      deliveredAt: shipment?.deliveredAt ?? null,
      returnWindowDays,
    });

    if (!eligibility.eligible) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        `This order is not eligible for return (must be delivered and within the ${returnWindowDays}-day return window).`,
        422,
        requestId
      );
    }

    const now = new Date();
    const returnDoc = await ReturnRequest.create({
      orderId: order._id,
      orderNumber: order.orderNumber,
      userId: order.userId,
      items: order.items.map((item) => ({
        variantId: item.variantId,
        sku: item.sku,
        title: item.title,
        qty: item.qty,
      })),
      reason: input.reason,
      evidence: input.evidence ?? [],
      status: "requested",
      restockCompleted: false,
      restockMovementIds: [],
    });

    order.returnRequestedAt = now;
    order.returnReason = input.reason;
    await order.save();

    await recordAuditLog({
      actorUserId: ownership.session.userId,
      actorRole: ownership.session.role,
      action: "return.requested",
      entityType: "return_request",
      entityId: returnDoc._id.toString(),
      requestId: ownership.requestId,
      summary: `Customer requested return for order ${order.orderNumber}`,
      after: {
        orderNumber: order.orderNumber,
        status: returnDoc.status,
      },
    });

    logger.info(
      {
        event: "return_request_created",
        orderNumber: order.orderNumber,
        returnRequestId: returnDoc._id.toString(),
        requestId: ownership.requestId,
      },
      "Customer return request created"
    );

    return apiJson(
      {
        requested: true,
        returnRequestId: returnDoc._id.toString(),
        orderNumber: order.orderNumber,
        status: returnDoc.status,
        returnRequestedAt: now.toISOString(),
      },
      201
    );
  } catch (error: unknown) {
    return handleRouteError(error, requestId);
  }
}
