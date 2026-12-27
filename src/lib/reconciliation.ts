import { connectToDatabase } from "./db";
import {
  fetchRazorpayPaymentsForWindow,
  fetchRazorpayRefundsForWindow,
} from "./razorpay";
import { AuditLog, Order, PaymentAttempt } from "@/models";

export type ReconciliationDiscrepancyType =
  | "missing_local_order"
  | "missing_local_payment"
  | "amount_mismatch"
  | "currency_mismatch"
  | "stuck_awaiting_payment"
  | "refund_mismatch";

export interface ReconciliationDiscrepancy {
  type: ReconciliationDiscrepancyType;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  razorpayRefundId?: string | null;
  orderNumber?: string | null;
  expectedPaise?: number;
  actualPaise?: number;
  detail: string;
}

export interface ReconciliationReport {
  windowStart: string;
  windowEnd: string;
  razorpayPaymentsChecked: number;
  razorpayRefundsChecked: number;
  localOrdersChecked: number;
  discrepancies: ReconciliationDiscrepancy[];
  isClean: boolean;
}

/**
 * Compares local Order and PaymentAttempt records against Razorpay's API
 * for the given time window (defaults to the previous 24 hours) and records
 * a summary in AuditLog for admin/Finance review.
 */
export async function reconcileRazorpayWindow(params?: {
  hoursBack?: number;
  now?: Date;
  actor?: string;
}): Promise<ReconciliationReport> {
  const now = params?.now ?? new Date();
  const hoursBack = Math.max(1, Math.min(168, params?.hoursBack ?? 24));
  const windowStartDate = new Date(now.getTime() - hoursBack * 60 * 60 * 1000);
  const fromUnix = Math.floor(windowStartDate.getTime() / 1000);
  const toUnix = Math.floor(now.getTime() / 1000);
  const actor = params?.actor ?? "system:daily-reconciliation";

  await connectToDatabase();

  const [rzpPaymentsResp, rzpRefundsResp, localOrders, localAttempts] =
    await Promise.all([
      fetchRazorpayPaymentsForWindow({ fromUnixSeconds: fromUnix, toUnixSeconds: toUnix }),
      fetchRazorpayRefundsForWindow({ fromUnixSeconds: fromUnix, toUnixSeconds: toUnix }),
      Order.find({
        createdAt: { $gte: windowStartDate, $lte: now },
        razorpayOrderId: { $type: "string" },
      }).lean(),
      PaymentAttempt.find({
        createdAt: { $gte: windowStartDate, $lte: now },
      }).lean(),
    ]);

  const discrepancies: ReconciliationDiscrepancy[] = [];
  const orderByRzpOrderId = new Map(
    localOrders
      .filter((o) => o.razorpayOrderId)
      .map((o) => [o.razorpayOrderId as string, o])
  );
  const attemptByRzpPaymentId = new Map(
    localAttempts
      .filter((a) => a.type === "payment" && a.razorpayPaymentId)
      .map((a) => [a.razorpayPaymentId as string, a])
  );
  const refundByRzpRefundId = new Map(
    localAttempts
      .filter((a) => (a.type === "refund" || a.type === "auto_refund") && a.razorpayRefundId)
      .map((a) => [a.razorpayRefundId as string, a])
  );

  for (const rzpPayment of rzpPaymentsResp.items) {
    if (rzpPayment.status !== "captured") continue;

    const order = rzpPayment.order_id
      ? orderByRzpOrderId.get(rzpPayment.order_id) ??
        (await Order.findOne({ razorpayOrderId: rzpPayment.order_id }).lean())
      : null;

    if (!order) {
      discrepancies.push({
        type: "missing_local_order",
        razorpayOrderId: rzpPayment.order_id,
        razorpayPaymentId: rzpPayment.id,
        actualPaise: rzpPayment.amount,
        detail: "Captured Razorpay payment has no matching local Order.",
      });
      continue;
    }

    if (rzpPayment.currency !== "INR") {
      discrepancies.push({
        type: "currency_mismatch",
        orderNumber: order.orderNumber,
        razorpayOrderId: rzpPayment.order_id,
        razorpayPaymentId: rzpPayment.id,
        detail: `Expected INR currency, received ${rzpPayment.currency}.`,
      });
    }

    if (rzpPayment.amount !== order.grandTotalPaise) {
      discrepancies.push({
        type: "amount_mismatch",
        orderNumber: order.orderNumber,
        razorpayOrderId: rzpPayment.order_id,
        razorpayPaymentId: rzpPayment.id,
        expectedPaise: order.grandTotalPaise,
        actualPaise: rzpPayment.amount,
        detail: "Captured Razorpay amount differs from local Order grandTotalPaise.",
      });
    }

    if (order.orderStatus === "awaiting_payment") {
      discrepancies.push({
        type: "stuck_awaiting_payment",
        orderNumber: order.orderNumber,
        razorpayOrderId: rzpPayment.order_id,
        razorpayPaymentId: rzpPayment.id,
        expectedPaise: order.grandTotalPaise,
        actualPaise: rzpPayment.amount,
        detail: "Payment is captured on Razorpay but local Order is still awaiting_payment.",
      });
    }

    if (!attemptByRzpPaymentId.has(rzpPayment.id)) {
      discrepancies.push({
        type: "missing_local_payment",
        orderNumber: order.orderNumber,
        razorpayOrderId: rzpPayment.order_id,
        razorpayPaymentId: rzpPayment.id,
        actualPaise: rzpPayment.amount,
        detail: "Captured Razorpay payment has no matching local PaymentAttempt record.",
      });
    }
  }

  for (const rzpRefund of rzpRefundsResp.items) {
    const localRefund = refundByRzpRefundId.get(rzpRefund.id);
    if (!localRefund) {
      discrepancies.push({
        type: "refund_mismatch",
        razorpayPaymentId: rzpRefund.payment_id,
        razorpayRefundId: rzpRefund.id,
        actualPaise: rzpRefund.amount,
        detail: "Razorpay refund has no matching local refund PaymentAttempt.",
      });
    } else if (localRefund.amountPaise !== rzpRefund.amount) {
      discrepancies.push({
        type: "refund_mismatch",
        razorpayPaymentId: rzpRefund.payment_id,
        razorpayRefundId: rzpRefund.id,
        expectedPaise: localRefund.amountPaise,
        actualPaise: rzpRefund.amount,
        detail: "Refund amount differs between Razorpay and local PaymentAttempt.",
      });
    }
  }

  const report: ReconciliationReport = {
    windowStart: windowStartDate.toISOString(),
    windowEnd: now.toISOString(),
    razorpayPaymentsChecked: rzpPaymentsResp.items.length,
    razorpayRefundsChecked: rzpRefundsResp.items.length,
    localOrdersChecked: localOrders.length,
    discrepancies,
    isClean: discrepancies.length === 0,
  };

  await AuditLog.create({
    actorUserId: actor,
    actorRole: "system",
    action: report.isClean
      ? "reconciliation.clean"
      : "reconciliation.discrepancies_found",
    entityType: "reconciliation",
    entityId: `${fromUnix}-${toUnix}`,
    requestId: `recon-${toUnix}`,
    summary: `Checked ${report.razorpayPaymentsChecked} Razorpay payments, ${report.razorpayRefundsChecked} refunds, ${report.localOrdersChecked} local orders; ${discrepancies.length} discrepancy(ies).`,
  });

  return report;
}
