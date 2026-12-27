import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { apiError, apiJson, createRequestId } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { queuePaymentFailedEmail } from "@/lib/email-notifications";
import { markOrderPaidOrAutoRefund } from "@/lib/order-settlement";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { razorpayWebhookPayloadSchema } from "@/lib/validators/checkout";
import { Order, PaymentAttempt, User, WebhookEvent } from "@/models";

function extractPaymentEntity(payload: Record<string, unknown>): {
  id?: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  error_description?: string;
} | null {
  const payment = payload.payment as { entity?: Record<string, unknown> } | undefined;
  const entity = payment?.entity;
  if (!entity || typeof entity !== "object") return null;
  return {
    id: typeof entity.id === "string" ? entity.id : undefined,
    order_id: typeof entity.order_id === "string" ? entity.order_id : undefined,
    amount: typeof entity.amount === "number" ? Math.trunc(entity.amount) : undefined,
    currency: typeof entity.currency === "string" ? entity.currency : undefined,
    status: typeof entity.status === "string" ? entity.status : undefined,
    error_description:
      typeof entity.error_description === "string"
        ? entity.error_description
        : undefined,
  };
}

function extractRefundEntity(payload: Record<string, unknown>): {
  id?: string;
  payment_id?: string;
  amount?: number;
  status?: string;
} | null {
  const refund = payload.refund as { entity?: Record<string, unknown> } | undefined;
  const entity = refund?.entity;
  if (!entity || typeof entity !== "object") return null;
  return {
    id: typeof entity.id === "string" ? entity.id : undefined,
    payment_id: typeof entity.payment_id === "string" ? entity.payment_id : undefined,
    amount: typeof entity.amount === "number" ? Math.trunc(entity.amount) : undefined,
    status: typeof entity.status === "string" ? entity.status : undefined,
  };
}

export async function POST(req: NextRequest) {
  const requestId = createRequestId(req);

  const rawBody = await req.text();
  const signatureHeader = req.headers.get("x-razorpay-signature");

  const signatureValid = verifyRazorpayWebhookSignature({
    rawBody,
    signatureHeader,
  });

  if (!signatureValid) {
    return apiError(
      "FORBIDDEN",
      "Invalid Razorpay webhook signature.",
      403,
      requestId
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 400, requestId);
  }

  const parsed = razorpayWebhookPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Unsupported webhook payload structure.",
      400,
      requestId
    );
  }

  const eventHeaderId = req.headers.get("x-razorpay-event-id")?.trim();
  const providerEventId =
    eventHeaderId && eventHeaderId.length > 0
      ? eventHeaderId
      : createHash("sha256").update(rawBody).digest("hex");

  await connectToDatabase();

  // Persist durably into WebhookEvent inbox; deduplicate by (provider, providerEventId).
  let webhookDoc;
  try {
    webhookDoc = await WebhookEvent.create({
      provider: "razorpay",
      providerEventId,
      eventType: parsed.data.event,
      payload: parsed.data.payload,
      signatureValid: true,
      status: "received",
      attempts: 1,
      receivedAt: new Date(),
    });
  } catch (error: unknown) {
    const maybeMongo = error as { code?: number };
    if (maybeMongo?.code === 11000) {
      return apiJson({ received: true, duplicate: true });
    }
    return apiError(
      "INTERNAL_ERROR",
      "Could not persist webhook event.",
      500,
      requestId
    );
  }

  try {
    const eventType = parsed.data.event;

    if (eventType === "payment.captured") {
      const payment = extractPaymentEntity(parsed.data.payload);
      if (
        payment?.id &&
        payment.order_id &&
        typeof payment.amount === "number" &&
        payment.currency
      ) {
        await markOrderPaidOrAutoRefund({
          razorpayOrderId: payment.order_id,
          razorpayPaymentId: payment.id,
          amountPaise: payment.amount,
          currency: payment.currency,
          actor: "webhook:razorpay",
        });
      }
    } else if (eventType === "payment.failed") {
      const payment = extractPaymentEntity(parsed.data.payload);
      if (payment?.order_id) {
        const order = await Order.findOne({
          razorpayOrderId: payment.order_id,
        }).lean();
        if (order && order.orderStatus === "awaiting_payment") {
          await Order.updateOne(
            { _id: order._id, orderStatus: "awaiting_payment" },
            { $set: { paymentStatus: "failed" } }
          );
          if (payment.id) {
            await PaymentAttempt.updateOne(
              { idempotencyKey: `pay_fail:${payment.id}` },
              {
                $setOnInsert: {
                  orderId: order._id,
                  razorpayOrderId: payment.order_id,
                  razorpayPaymentId: payment.id,
                  type: "payment",
                  amountPaise: payment.amount ?? order.grandTotalPaise,
                  currency: "INR",
                  status: "failed",
                  reason: payment.error_description ?? "Payment failed",
                  idempotencyKey: `pay_fail:${payment.id}`,
                  initiatedBy: "webhook:razorpay",
                },
              },
              { upsert: true }
            );
          }
          const user = await User.findById(order.userId)
            .select({ email: 1, name: 1 })
            .lean();
          if (user?.email) {
            void queuePaymentFailedEmail({
              to: user.email,
              customerName: user.name || order.shippingAddressSnapshot.recipient,
              orderNumber: order.orderNumber,
              orderId: order._id.toString(),
              reason: payment.error_description ?? null,
            });
          }
        }
      }
    } else if (eventType === "refund.processed" || eventType === "refund.failed") {
      const refund = extractRefundEntity(parsed.data.payload);
      if (refund?.id && refund.payment_id) {
        const newStatus =
          eventType === "refund.processed" ? "refunded" : "refund_failed";
        const attempt = await PaymentAttempt.findOneAndUpdate(
          { razorpayRefundId: refund.id },
          { $set: { status: newStatus } },
          { new: true }
        );
        if (attempt && eventType === "refund.processed") {
          await Order.updateOne(
            { _id: attempt.orderId },
            {
              $set: {
                paymentStatus: "refunded",
                orderStatus: "refunded",
                refundedAt: new Date(),
              },
            }
          );
        }
      }
    }

    await WebhookEvent.updateOne(
      { _id: webhookDoc._id },
      { $set: { status: "processed", processedAt: new Date(), lastError: null } }
    );

    return apiJson({ received: true, duplicate: false, eventId: providerEventId });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Processing failed";
    await WebhookEvent.updateOne(
      { _id: webhookDoc._id },
      { $set: { status: "failed", lastError: message.slice(0, 500) } }
    );
    return apiError(
      "INTERNAL_ERROR",
      "Webhook persisted but processing failed; retry required.",
      500,
      requestId
    );
  }
}
