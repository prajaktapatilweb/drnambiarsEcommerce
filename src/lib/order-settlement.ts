import mongoose from "mongoose";
import { connectToDatabase } from "./db";
import {
  queueAdminLowStockAlert,
  queueAdminNewOrderAlert,
} from "./email-notifications";
import { enqueueInvoiceJob } from "./queues";
import { createRazorpayRefund } from "./razorpay";
import {
  AuditLog,
  Batch,
  Cart,
  Coupon,
  InventoryMovement,
  InventoryReservation,
  Order,
  PaymentAttempt,
  allocateInvoiceNumber,
} from "@/models";

export interface SettlementResult {
  outcome:
    | "paid"
    | "already_paid"
    | "auto_refund_initiated"
    | "already_refunded"
    | "amount_mismatch"
    | "order_not_found";
  orderNumber?: string;
  invoiceNumber?: string | null;
  razorpayRefundId?: string | null;
  message: string;
}

class InsufficientStockForLatePaymentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InsufficientStockForLatePaymentError";
  }
}

/**
 * Exactly-once transactional payment settlement.
 * - Verifies order amount & currency match the captured payment in integer paise.
 * - Inside a MongoDB Replica Set transaction:
 *   - If reservation is still `active`, decrements stockQty + reservedQty together.
 *   - If reservation expired/released (late payment), tries to re-allocate stock from
 *     live unexpired batches; if sold out, triggers an idempotent auto-refund.
 *   - Allocates sequential GST invoice number, records PaymentAttempt, InventoryMovement,
 *     increments Coupon usedCount, and clears the customer's Cart.
 */
export async function markOrderPaidOrAutoRefund(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  amountPaise: number;
  currency: string;
  actor: string;
}): Promise<SettlementResult> {
  await connectToDatabase();

  const existingOrder = await Order.findOne({
    razorpayOrderId: params.razorpayOrderId,
  }).lean();

  if (!existingOrder) {
    return {
      outcome: "order_not_found",
      message: "No local order matches this Razorpay order ID.",
    };
  }

  // Exact integer-paise & currency verification.
  if (
    params.currency !== "INR" ||
    !Number.isInteger(params.amountPaise) ||
    params.amountPaise !== existingOrder.grandTotalPaise
  ) {
    await AuditLog.create({
      actorUserId: params.actor,
      actorRole: "system",
      action: "payment.amount_mismatch",
      entityType: "order",
      entityId: existingOrder._id.toString(),
      requestId: params.razorpayPaymentId,
      summary: `Payment mismatch for ${existingOrder.orderNumber}: expected ${existingOrder.grandTotalPaise} paise INR, got ${params.amountPaise} ${params.currency}.`,
    });
    return {
      outcome: "amount_mismatch",
      orderNumber: existingOrder.orderNumber,
      message: "Captured payment amount or currency does not match the order total.",
    };
  }

  if (existingOrder.orderStatus === "paid" || existingOrder.paymentStatus === "captured") {
    return {
      outcome: "already_paid",
      orderNumber: existingOrder.orderNumber,
      invoiceNumber: existingOrder.invoiceNumber,
      message: "Order is already marked paid.",
    };
  }

  if (
    existingOrder.paymentStatus === "refunded" ||
    existingOrder.paymentStatus === "auto_refund_pending"
  ) {
    return {
      outcome: "already_refunded",
      orderNumber: existingOrder.orderNumber,
      message: "An automatic refund has already been recorded for this order.",
    };
  }

  const session = await mongoose.startSession();
  try {
    let committedInvoiceNumber: string | null = null;
    const state: { outcome: SettlementResult["outcome"] } = { outcome: "paid" };

    await session.withTransaction(async () => {
      const order = await Order.findOne({
        _id: existingOrder._id,
        orderStatus: "awaiting_payment",
        paymentStatus: { $in: ["pending", "authorized", "failed"] },
      }).session(session);

      if (!order) {
        state.outcome = "already_paid";
        return;
      }

      const now = new Date();
      const reservation = order.reservationId
        ? await InventoryReservation.findById(order.reservationId).session(session)
        : null;

      if (reservation && reservation.status === "active") {
        // Reservation is still held — decrement stockQty and reservedQty atomically.
        for (const item of reservation.items) {
          const updated = await Batch.updateOne(
            {
              _id: item.batchId,
              stockQty: { $gte: item.qty },
              reservedQty: { $gte: item.qty },
            },
            {
              $inc: { stockQty: -item.qty, reservedQty: -item.qty },
            },
            { session }
          );
          if (updated.modifiedCount !== 1) {
            throw new InsufficientStockForLatePaymentError(
              "Reserved batch stock is no longer sufficient to fulfil order."
            );
          }

          await InventoryMovement.create(
            [
              {
                productId: item.productId,
                variantId: item.variantId,
                batchId: item.batchId,
                type: "commit",
                qtyDelta: -item.qty,
                reservedDelta: -item.qty,
                orderId: order._id,
                reservationId: reservation._id,
                actor: params.actor,
                reason: `Payment captured for ${order.orderNumber}`,
              },
            ],
            { session }
          );
        }

        reservation.status = "converted";
        await reservation.save({ session });
      } else {
        // Late payment after reservation expired/released — attempt direct allocation.
        for (const line of order.items) {
          let remaining = line.qty;
          const candidateBatches = await Batch.find({
            variantId: line.variantId,
            isActive: true,
            expiryDate: { $gt: now },
          })
            .sort({ expiryDate: 1 })
            .session(session);

          for (const batch of candidateBatches) {
            if (remaining <= 0) break;
            const available = Math.max(0, batch.stockQty - batch.reservedQty);
            if (available <= 0) continue;
            const take = Math.min(available, remaining);

            const updated = await Batch.updateOne(
              {
                _id: batch._id,
                $expr: {
                  $gte: [{ $subtract: ["$stockQty", "$reservedQty"] }, take],
                },
              },
              { $inc: { stockQty: -take } },
              { session }
            );

            if (updated.modifiedCount === 1) {
              remaining -= take;
              await InventoryMovement.create(
                [
                  {
                    productId: line.productId,
                    variantId: line.variantId,
                    batchId: batch._id,
                    type: "commit",
                    qtyDelta: -take,
                    reservedDelta: 0,
                    orderId: order._id,
                    reservationId: reservation?._id ?? null,
                    actor: params.actor,
                    reason: `Late payment captured and allocated for ${order.orderNumber}`,
                  },
                ],
                { session }
              );
            }
          }

          if (remaining > 0) {
            throw new InsufficientStockForLatePaymentError(
              `Sold out after reservation expiry for ${line.title} (${line.variantLabel}).`
            );
          }
        }
      }

      const invoiceNumber = await allocateInvoiceNumber(session);
      committedInvoiceNumber = invoiceNumber;

      order.orderStatus = "paid";
      order.paymentStatus = "captured";
      order.razorpayPaymentId = params.razorpayPaymentId;
      order.invoiceNumber = invoiceNumber;
      order.paidAt = now;
      await order.save({ session });

      await PaymentAttempt.updateOne(
        { idempotencyKey: `pay:${params.razorpayPaymentId}` },
        {
          $setOnInsert: {
            orderId: order._id,
            razorpayOrderId: params.razorpayOrderId,
            razorpayPaymentId: params.razorpayPaymentId,
            type: "payment",
            amountPaise: params.amountPaise,
            currency: "INR",
            status: "captured",
            reason: "Payment captured and verified",
            idempotencyKey: `pay:${params.razorpayPaymentId}`,
            initiatedBy: params.actor,
          },
        },
        { upsert: true, session }
      );

      if (order.couponCode) {
        await Coupon.updateOne(
          { code: order.couponCode },
          { $inc: { usedCount: 1 } },
          { session }
        );
      }

      await Cart.updateOne(
        { userId: order.userId },
        { $set: { items: [], couponCode: null } },
        { session }
      );
    });

    if (state.outcome === "paid") {
      // Non-blocking BullMQ side effects after transaction commits.
      const itemCount = existingOrder.items.reduce((sum, i) => sum + i.qty, 0);
      void Promise.allSettled([
        enqueueInvoiceJob({
          orderId: existingOrder._id.toString(),
          orderNumber: existingOrder.orderNumber,
          notifyCustomer: true,
        }),
        queueAdminNewOrderAlert({
          orderNumber: existingOrder.orderNumber,
          orderId: existingOrder._id.toString(),
          grandTotalPaise: existingOrder.grandTotalPaise,
          itemCount,
        }),
        (async () => {
          const variantIds = existingOrder.items.map((i) => i.variantId);
          const lowBatches = await Batch.find({
            variantId: { $in: variantIds },
            isActive: true,
          }).lean();
          for (const b of lowBatches) {
            const avail = Math.max(0, b.stockQty - b.reservedQty);
            if (avail <= b.lowStockThreshold) {
              const matchedItem = existingOrder.items.find(
                (i) => i.variantId.toString() === b.variantId.toString()
              );
              await queueAdminLowStockAlert({
                sku: matchedItem?.sku ?? b.variantId.toString(),
                batchNumber: b.batchNumber,
                availableQty: avail,
                threshold: b.lowStockThreshold,
              });
            }
          }
        })(),
      ]);
    }

    return {
      outcome: state.outcome,
      orderNumber: existingOrder.orderNumber,
      invoiceNumber: committedInvoiceNumber,
      message:
        state.outcome === "already_paid"
          ? "Order is already marked paid."
          : "Payment verified and order marked paid.",
    };
  } catch (error: unknown) {
    if (error instanceof InsufficientStockForLatePaymentError) {
      return initiateLatePaymentAutoRefund({
        orderId: existingOrder._id,
        orderNumber: existingOrder.orderNumber,
        razorpayOrderId: params.razorpayOrderId,
        razorpayPaymentId: params.razorpayPaymentId,
        amountPaise: params.amountPaise,
        reason: error.message,
        actor: params.actor,
      });
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

async function initiateLatePaymentAutoRefund(params: {
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  amountPaise: number;
  reason: string;
  actor: string;
}): Promise<SettlementResult> {
  const idempotencyKey = `auto_refund:${params.razorpayPaymentId}`;
  const existingRefund = await PaymentAttempt.findOne({ idempotencyKey }).lean();
  if (existingRefund) {
    return {
      outcome: "already_refunded",
      orderNumber: params.orderNumber,
      razorpayRefundId: existingRefund.razorpayRefundId,
      message: "Automatic refund was already initiated for this late payment.",
    };
  }

  let refundId: string | null = null;
  let refundStatus: "refund_initiated" | "refunded" | "refund_failed" =
    "refund_initiated";
  let failureNote = params.reason;

  try {
    const refund = await createRazorpayRefund({
      paymentId: params.razorpayPaymentId,
      amountPaise: params.amountPaise,
      idempotencyKey,
      notes: {
        order_number: params.orderNumber,
        reason: "late_payment_sold_out",
      },
    });
    refundId = refund.id;
    refundStatus = refund.status === "processed" ? "refunded" : "refund_initiated";
  } catch (err: unknown) {
    refundStatus = "refund_failed";
    failureNote =
      err instanceof Error ? `${params.reason} | Refund API error: ${err.message}` : params.reason;
  }

  await PaymentAttempt.create({
    orderId: params.orderId,
    razorpayOrderId: params.razorpayOrderId,
    razorpayPaymentId: params.razorpayPaymentId,
    razorpayRefundId: refundId,
    type: "auto_refund",
    amountPaise: params.amountPaise,
    currency: "INR",
    status: refundStatus,
    reason: failureNote,
    idempotencyKey,
    initiatedBy: params.actor,
  });

  await Order.updateOne(
    { _id: params.orderId },
    {
      $set: {
        orderStatus: refundStatus === "refunded" ? "refunded" : "cancelled",
        paymentStatus:
          refundStatus === "refunded" ? "refunded" : "auto_refund_pending",
        fulfilmentStatus: "cancelled",
        razorpayPaymentId: params.razorpayPaymentId,
        cancelledAt: new Date(),
        ...(refundStatus === "refunded" ? { refundedAt: new Date() } : {}),
      },
    }
  );

  await AuditLog.create({
    actorUserId: params.actor,
    actorRole: "system",
    action: "payment.auto_refund",
    entityType: "order",
    entityId: params.orderId.toString(),
    requestId: params.razorpayPaymentId,
    summary: `Auto-refund (${refundStatus}) for late payment on sold-out order ${params.orderNumber}.`,
  });

  return {
    outcome: "auto_refund_initiated",
    orderNumber: params.orderNumber,
    razorpayRefundId: refundId,
    message:
      "Item sold out after reservation expiry. An automatic refund has been initiated.",
  };
}

/**
 * Releases expired `active` stock reservations and returns reservedQty back to available stock.
 */
export async function releaseExpiredReservations(actor = "system:expiry-sweep"): Promise<{
  releasedCount: number;
}> {
  await connectToDatabase();
  const now = new Date();
  const expired = await InventoryReservation.find({
    status: "active",
    expiresAt: { $lte: now },
  }).limit(100);

  let releasedCount = 0;

  for (const reservation of expired) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const claimed = await InventoryReservation.findOneAndUpdate(
          { _id: reservation._id, status: "active" },
          { $set: { status: "expired" } },
          { new: true, session }
        );
        if (!claimed) return;

        for (const item of claimed.items) {
          await Batch.updateOne(
            { _id: item.batchId, reservedQty: { $gte: item.qty } },
            { $inc: { reservedQty: -item.qty } },
            { session }
          );

          await InventoryMovement.create(
            [
              {
                productId: item.productId,
                variantId: item.variantId,
                batchId: item.batchId,
                type: "release",
                qtyDelta: 0,
                reservedDelta: -item.qty,
                orderId: null,
                reservationId: claimed._id,
                actor,
                reason: "Reservation expired before payment capture",
              },
            ],
            { session }
          );
        }

        releasedCount += 1;
      });
    } finally {
      await session.endSession();
    }
  }

  return { releasedCount };
}
