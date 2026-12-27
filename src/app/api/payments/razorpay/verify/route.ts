import { NextRequest } from "next/server";
import { apiError, apiJson, handleRouteError } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { markOrderPaidOrAutoRefund } from "@/lib/order-settlement";
import { requireAuth, requireOwnership } from "@/lib/rbac";
import {
  fetchRazorpayPayment,
  verifyRazorpayPaymentSignature,
} from "@/lib/razorpay";
import { verifyRazorpayPaymentSchema } from "@/lib/validators/checkout";
import { Order } from "@/models";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await req.json();
    const input = verifyRazorpayPaymentSchema.parse(rawBody);

    await connectToDatabase();

    const order = await Order.findOne({
      razorpayOrderId: input.razorpay_order_id,
    }).lean();

    if (!order) {
      return apiError("NOT_FOUND", "Order not found.", 404, auth.requestId);
    }

    const ownerCheck = await requireOwnership(undefined, order.userId.toString());
    if (!ownerCheck.ok) return ownerCheck.response;

    const validSig = verifyRazorpayPaymentSignature({
      razorpayOrderId: input.razorpay_order_id,
      razorpayPaymentId: input.razorpay_payment_id,
      signature: input.razorpay_signature,
    });

    if (!validSig) {
      return apiError(
        "FORBIDDEN",
        "Payment signature verification failed.",
        403,
        auth.requestId
      );
    }

    // Fetch authoritative payment record from Razorpay to confirm amount, currency, and order_id.
    const payment = await fetchRazorpayPayment(input.razorpay_payment_id);

    if (payment.order_id !== input.razorpay_order_id) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        "Payment does not belong to the specified order.",
        422,
        auth.requestId
      );
    }

    if (payment.currency !== "INR" || payment.amount !== order.grandTotalPaise) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        "Payment amount or currency does not match the server order total.",
        422,
        auth.requestId
      );
    }

    if (payment.status !== "captured" && payment.status !== "authorized") {
      return apiError(
        "CONFLICT",
        `Payment is currently in status '${payment.status}'.`,
        409,
        auth.requestId
      );
    }

    if (payment.status === "authorized") {
      return apiJson({
        outcome: "authorized_pending_capture",
        orderNumber: order.orderNumber,
        message: "Payment authorized. Waiting for capture confirmation.",
      });
    }

    const result = await markOrderPaidOrAutoRefund({
      razorpayOrderId: input.razorpay_order_id,
      razorpayPaymentId: input.razorpay_payment_id,
      amountPaise: payment.amount,
      currency: payment.currency,
      actor: auth.session.userId,
    });

    return apiJson(result);
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
