import mongoose from "mongoose";
import { recordAuditLog } from "./audit";
import { connectToDatabase } from "./db";
import { queueOrderCancelledEmail } from "./email-notifications";
import { logger } from "./logger";
import { isOrderCancelEligible } from "./orders";
import { getCourierProvider } from "./shipping";
import {
  Batch,
  InventoryMovement,
  Order,
  Shipment,
  User,
  type UserRole,
} from "@/models";

export class CancellationEligibilityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CancellationEligibilityError";
  }
}

export interface CancelOrderResult {
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  fulfilmentStatus: string;
  cancelledAt: Date;
  restockedUnits: number;
  courierCancelled: boolean;
}

/**
 * Cancels an order in permitted states (paid/packed before courier pickup):
 *  - Cancels Shiprocket/courier shipment if already created (best-effort)
 *  - Atomically releases/restocks committed batch inventory with InventoryMovement entry
 *  - Records cancellation reason + AuditLog
 *  - Enqueues customer order_cancelled email
 */
export async function cancelOrderWithRestock(params: {
  orderId: string;
  reason: string;
  actorUserId: string;
  actorRole: UserRole;
  requestId: string;
}): Promise<CancelOrderResult> {
  await connectToDatabase();

  const order = await Order.findById(params.orderId);
  if (!order) {
    throw new CancellationEligibilityError("Order not found.");
  }

  if (!isOrderCancelEligible(order)) {
    throw new CancellationEligibilityError(
      `Order ${order.orderNumber} cannot be cancelled from status "${order.orderStatus}" / "${order.fulfilmentStatus}".`
    );
  }

  // Cancel courier shipment if already created prior to pickup.
  let courierCancelled = false;
  const existingShipment = await Shipment.findOne({ orderId: order._id }).lean();
  if (
    existingShipment &&
    (existingShipment.shiprocketOrderId || existingShipment.awbCode)
  ) {
    try {
      const courier = getCourierProvider();
      const cancelRes = await courier.cancelShipment({
        shiprocketOrderId: existingShipment.shiprocketOrderId,
        awbCode: existingShipment.awbCode,
      });
      courierCancelled = cancelRes.cancelled;
    } catch (err: unknown) {
      logger.warn(
        {
          event: "cancel_courier_shipment_failed",
          orderNumber: order.orderNumber,
          errorMessage: err instanceof Error ? err.message : String(err),
        },
        "Best-effort courier shipment cancellation failed"
      );
    }
  }

  const now = new Date();
  const restockReason = `cancel_restock:${order.orderNumber}`;
  let restockedUnits = 0;
  const beforeState = {
    orderStatus: order.orderStatus,
    fulfilmentStatus: order.fulfilmentStatus,
  };

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const freshOrder = await Order.findById(order._id).session(session);
      if (!freshOrder || !isOrderCancelEligible(freshOrder)) {
        throw new CancellationEligibilityError(
          `Order ${order.orderNumber} is no longer eligible for cancellation.`
        );
      }

      freshOrder.orderStatus = "cancelled";
      freshOrder.fulfilmentStatus = "cancelled";
      freshOrder.cancelledAt = now;
      freshOrder.cancelReason = params.reason;
      freshOrder.shipment.status = existingShipment
        ? "cancelled"
        : freshOrder.shipment.status;
      await freshOrder.save({ session });

      if (existingShipment) {
        await Shipment.updateOne(
          { _id: existingShipment._id },
          {
            $set: { status: "cancelled", lastSyncedAt: now },
            $push: {
              events: {
                status: "cancelled",
                rawStatus: "CANCELLED",
                activity: "Order cancelled prior to pickup",
                location: "",
                timestamp: now,
              },
            },
          },
          { session }
        );
      }

      // Guard against duplicate restock movements for this order cancellation.
      const existingRestock = await InventoryMovement.findOne({
        orderId: freshOrder._id,
        type: "restock",
        reason: restockReason,
      })
        .session(session)
        .lean();

      if (!existingRestock) {
        const committedMovements = await InventoryMovement.find({
          orderId: freshOrder._id,
          type: "commit",
        })
          .session(session)
          .lean();

        for (const commit of committedMovements) {
          const qtyToRestore = Math.abs(commit.qtyDelta);
          if (qtyToRestore <= 0) continue;

          await Batch.updateOne(
            { _id: commit.batchId },
            { $inc: { stockQty: qtyToRestore } },
            { session }
          );

          await InventoryMovement.create(
            [
              {
                productId: commit.productId,
                variantId: commit.variantId,
                batchId: commit.batchId,
                type: "restock",
                qtyDelta: qtyToRestore,
                reservedDelta: 0,
                orderId: freshOrder._id,
                reservationId: commit.reservationId,
                actor: params.actorUserId,
                reason: restockReason,
              },
            ],
            { session }
          );

          restockedUnits += qtyToRestore;
        }
      }
    });
  } finally {
    await session.endSession();
  }

  await recordAuditLog({
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: "order.cancelled",
    entityType: "order",
    entityId: order._id.toString(),
    requestId: params.requestId,
    summary: `Cancelled order ${order.orderNumber} (restocked ${restockedUnits} units, courierCancelled=${courierCancelled})`,
    before: beforeState,
    after: {
      orderStatus: "cancelled",
      fulfilmentStatus: "cancelled",
      restockedUnits,
      courierCancelled,
    },
  });

  const user = await User.findById(order.userId)
    .select({ email: 1, name: 1 })
    .lean();
  if (user?.email) {
    void queueOrderCancelledEmail({
      to: user.email,
      customerName: user.name || order.shippingAddressSnapshot.recipient,
      orderNumber: order.orderNumber,
      orderId: order._id.toString(),
      reason: params.reason,
    });
  }

  logger.info(
    {
      event: "order_cancelled_with_restock",
      orderNumber: order.orderNumber,
      restockedUnits,
      courierCancelled,
      actorRole: params.actorRole,
      requestId: params.requestId,
    },
    "Order cancelled and inventory restocked"
  );

  return {
    orderId: order._id.toString(),
    orderNumber: order.orderNumber,
    orderStatus: "cancelled",
    fulfilmentStatus: "cancelled",
    cancelledAt: now,
    restockedUnits,
    courierCancelled,
  };
}
