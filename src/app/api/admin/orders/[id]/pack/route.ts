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
import { Order } from "@/models";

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
    await connectToDatabase();
    const order = await Order.findById(id);
    if (!order) {
      return apiError("NOT_FOUND", "Order not found.", 404, auth.requestId);
    }

    if (order.orderStatus !== "paid") {
      return apiError(
        "BUSINESS_RULE_ERROR",
        `Order ${order.orderNumber} cannot be marked as packed (order status: ${order.orderStatus}).`,
        422,
        auth.requestId
      );
    }

    if (order.fulfilmentStatus !== "unfulfilled") {
      return apiError(
        "BUSINESS_RULE_ERROR",
        `Order ${order.orderNumber} is already "${order.fulfilmentStatus}".`,
        422,
        auth.requestId
      );
    }

    const previous = order.fulfilmentStatus;
    order.fulfilmentStatus = "packed";
    await order.save();

    await recordAuditLog({
      actorUserId: auth.session.userId,
      actorRole: auth.session.role,
      action: "order.mark_packed",
      entityType: "order",
      entityId: order._id.toString(),
      requestId: auth.requestId,
      summary: `Marked order ${order.orderNumber} as packed`,
      before: { fulfilmentStatus: previous },
      after: { fulfilmentStatus: "packed" },
    });

    logger.info(
      {
        event: "order_marked_packed",
        orderNumber: order.orderNumber,
        actorRole: auth.session.role,
        requestId: auth.requestId,
      },
      "Order marked as packed"
    );

    return apiJson({
      orderId: order._id.toString(),
      orderNumber: order.orderNumber,
      fulfilmentStatus: order.fulfilmentStatus,
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
