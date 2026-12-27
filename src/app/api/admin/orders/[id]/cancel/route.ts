import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import {
  CancellationEligibilityError,
  cancelOrderWithRestock,
} from "@/lib/cancellation";
import { requireRole } from "@/lib/rbac";
import { orderReasonSchema } from "@/lib/validators/orders";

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
    return apiError("INVALID_ID", "Invalid order ID.", 400, auth.requestId);
  }

  try {
    const rawBody: unknown = await req.json();
    const input = orderReasonSchema.parse(rawBody);

    const result = await cancelOrderWithRestock({
      orderId: id,
      reason: input.reason,
      actorUserId: auth.session.userId,
      actorRole: auth.session.role,
      requestId: auth.requestId,
    });

    return apiJson({
      cancelled: true,
      orderId: result.orderId,
      orderNumber: result.orderNumber,
      orderStatus: result.orderStatus,
      fulfilmentStatus: result.fulfilmentStatus,
      cancelledAt: result.cancelledAt.toISOString(),
      restockedUnits: result.restockedUnits,
      courierCancelled: result.courierCancelled,
    });
  } catch (error: unknown) {
    if (error instanceof CancellationEligibilityError) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        error.message,
        422,
        auth.requestId
      );
    }
    return handleRouteError(error, auth.requestId);
  }
}
