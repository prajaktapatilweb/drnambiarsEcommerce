import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  createRequestId,
  handleRouteError,
} from "@/lib/api-error";
import {
  CancellationEligibilityError,
  cancelOrderWithRestock,
} from "@/lib/cancellation";
import { connectToDatabase } from "@/lib/db";
import { requireOwnership } from "@/lib/rbac";
import { orderReasonSchema } from "@/lib/validators/orders";
import { Order } from "@/models";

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
    const order = await Order.findOne({ orderNumber: normalized })
      .select({ _id: 1, userId: 1 })
      .lean();
    if (!order) {
      return apiError("NOT_FOUND", "Order not found.", 404, requestId);
    }

    const ownership = await requireOwnership(req, order.userId.toString());
    if (!ownership.ok) return ownership.response;

    const rawBody: unknown = await req.json();
    const input = orderReasonSchema.parse(rawBody);

    const result = await cancelOrderWithRestock({
      orderId: order._id.toString(),
      reason: input.reason,
      actorUserId: ownership.session.userId,
      actorRole: ownership.session.role,
      requestId: ownership.requestId,
    });

    return apiJson({
      cancelled: true,
      orderNumber: result.orderNumber,
      orderStatus: result.orderStatus,
      fulfilmentStatus: result.fulfilmentStatus,
      cancelledAt: result.cancelledAt.toISOString(),
      restockedUnits: result.restockedUnits,
      courierCancelled: result.courierCancelled,
    });
  } catch (error: unknown) {
    if (error instanceof CancellationEligibilityError) {
      return apiError("BUSINESS_RULE_ERROR", error.message, 422, requestId);
    }
    return handleRouteError(error, requestId);
  }
}
