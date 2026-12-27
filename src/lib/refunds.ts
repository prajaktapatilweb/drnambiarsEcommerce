import mongoose from "mongoose";
import { recordAuditLog } from "./audit";
import {
  generateCreditNotePdf,
  saveCreditNotePdfToDisk,
} from "./credit-note-pdf";
import { connectToDatabase } from "./db";
import { queueRefundProcessedEmail } from "./email-notifications";
import { logger } from "./logger";
import {
  RazorpayApiError,
  createRazorpayRefund,
  fetchRazorpayRefundsForWindow,
} from "./razorpay";
import {
  Order,
  PaymentAttempt,
  Refund,
  User,
  allocateCreditNoteNumber,
  type IRefund,
  type UserRole,
} from "@/models";

export class RefundRuleError extends Error {
  readonly status: number;

  constructor(message: string, status = 422) {
    super(message);
    this.name = "RefundRuleError";
    this.status = status;
  }
}

/**
 * Returns the maximum single-refund limit in integer paise allowed for the given role.
 * Draft defaults pending client confirmation in docs/QUESTIONS.md.
 */
export function getMaxRefundLimitPaiseForRole(role: UserRole): number | null {
  if (role === "super_admin") {
    const raw = Number.parseInt(
      process.env.REFUND_LIMIT_SUPER_ADMIN_PAISE?.trim() || "",
      10
    );
    return Number.isFinite(raw) && raw > 0 ? raw : null; // Unlimited by default for owner
  }

  if (role === "finance_refund_staff") {
    const raw = Number.parseInt(
      process.env.REFUND_LIMIT_FINANCE_PAISE?.trim() || "",
      10
    );
    // Default ₹5,000 limit pending client sign-off.
    return Number.isFinite(raw) && raw > 0 ? raw : 500_000;
  }

  return 0;
}

export interface InitiateRefundInput {
  orderId: string;
  operationId: string;
  amountPaise: number;
  reason: string;
  returnRequestId?: string;
  actorUserId: string;
  actorRole: UserRole;
  requestId: string;
}

export interface InitiateRefundResult {
  reused: boolean;
  refund: IRefund;
  remainingRefundablePaise: number;
}

/**
 * Idempotently initiates a full or partial Razorpay refund:
 *  - Deduplicates on unique Refund.operationId
 *  - Enforces per-role refund limits
 *  - Atomically validates remaining refundable balance (in integer paise)
 *  - Calls Razorpay refund API wrapped with opossum + AbortController timeout
 *  - Generates sequential GST Credit Note PDF on completion
 *  - Records AuditLog and enqueues refund_processed customer email
 */
export async function initiateOrderRefund(
  input: InitiateRefundInput
): Promise<InitiateRefundResult> {
  await connectToDatabase();

  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
    throw new RefundRuleError("Refund amount must be a positive integer in paise.");
  }

  // Per-role refund limit check.
  const limitPaise = getMaxRefundLimitPaiseForRole(input.actorRole);
  if (limitPaise === 0) {
    throw new RefundRuleError("Role is not permitted to initiate refunds.", 403);
  }
  if (limitPaise !== null && input.amountPaise > limitPaise) {
    throw new RefundRuleError(
      `Refund amount exceeds your role limit of ₹${(limitPaise / 100).toFixed(2)}.`,
      403
    );
  }

  // Idempotency: return existing Refund record if operationId was already used.
  const existingByOp = await Refund.findOne({
    operationId: input.operationId,
  });
  if (existingByOp) {
    const order = await Order.findById(existingByOp.orderId).lean();
    const usedTotal = await Refund.aggregate<{ total: number }>([
      {
        $match: {
          orderId: existingByOp.orderId,
          status: { $in: ["pending", "processed"] },
        },
      },
      { $group: { _id: null, total: { $sum: "$amountPaise" } } },
    ]);
    const refundedSoFar = usedTotal[0]?.total ?? 0;
    return {
      reused: true,
      refund: existingByOp,
      remainingRefundablePaise: Math.max(
        0,
        (order?.grandTotalPaise ?? 0) - refundedSoFar
      ),
    };
  }

  const order = await Order.findById(input.orderId).lean();
  if (!order) {
    throw new RefundRuleError("Order not found.", 404);
  }

  if (!order.razorpayPaymentId || !order.paidAt) {
    throw new RefundRuleError(
      `Order ${order.orderNumber} has no captured Razorpay payment to refund.`
    );
  }

  // Atomically validate remaining refundable balance & reserve pending Refund record.
  let refundDoc: IRefund;
  let remainingAfter = 0;

  const session = await mongoose.startSession();
  try {
    let createdDoc: IRefund | null = null;
    await session.withTransaction(async () => {
      const priorRefunds = await Refund.find({
        orderId: order._id,
        status: { $in: ["pending", "processed"] },
      })
        .select({ amountPaise: 1 })
        .session(session)
        .lean();

      const alreadyRefunded = priorRefunds.reduce(
        (sum, r) => sum + r.amountPaise,
        0
      );
      const remaining = order.grandTotalPaise - alreadyRefunded;

      if (input.amountPaise > remaining) {
        throw new RefundRuleError(
          `Refund amount (${input.amountPaise} paise) exceeds remaining refundable balance (${Math.max(0, remaining)} paise).`,
          409
        );
      }

      const refundType =
        input.amountPaise === remaining && alreadyRefunded === 0
          ? "full"
          : input.amountPaise === remaining
            ? "partial"
            : "partial";

      remainingAfter = remaining - input.amountPaise;

      const [created] = await Refund.create(
        [
          {
            operationId: input.operationId,
            orderId: order._id,
            orderNumber: order.orderNumber,
            returnRequestId:
              input.returnRequestId &&
              mongoose.Types.ObjectId.isValid(input.returnRequestId)
                ? new mongoose.Types.ObjectId(input.returnRequestId)
                : null,
            razorpayPaymentId: order.razorpayPaymentId!,
            razorpayRefundId: null,
            amountPaise: input.amountPaise,
            currency: "INR",
            type: refundType,
            status: "pending",
            reason: input.reason,
            creditNoteNumber: null,
            creditNotePdfPath: null,
            initiatedBy: input.actorUserId,
            initiatedByRole: input.actorRole,
            failureReason: null,
            processedAt: null,
          },
        ],
        { session }
      );
      createdDoc = created!;
    });
    refundDoc = createdDoc!;
  } catch (err: unknown) {
    const maybeMongo = err as { code?: number };
    if (maybeMongo?.code === 11000) {
      const existing = await Refund.findOne({ operationId: input.operationId });
      if (existing) {
        return {
          reused: true,
          refund: existing,
          remainingRefundablePaise: 0,
        };
      }
    }
    throw err;
  } finally {
    await session.endSession();
  }

  // Execute external Razorpay Refund API call (opossum + AbortController inside razorpayRequest).
  let rzpRefund;
  try {
    rzpRefund = await createRazorpayRefund({
      paymentId: order.razorpayPaymentId,
      amountPaise: input.amountPaise,
      idempotencyKey: input.operationId,
      notes: {
        order_number: order.orderNumber,
        operation_id: input.operationId,
      },
    });
  } catch (err: unknown) {
    const message =
      err instanceof RazorpayApiError
        ? `${err.code}: ${err.message}`
        : err instanceof Error
          ? err.message
          : "Razorpay refund call failed";

    await Refund.updateOne(
      { _id: refundDoc._id },
      { $set: { status: "failed", failureReason: message.slice(0, 500) } }
    );

    await recordAuditLog({
      actorUserId: input.actorUserId,
      actorRole: input.actorRole,
      action: "refund.failed",
      entityType: "order",
      entityId: order._id.toString(),
      requestId: input.requestId,
      summary: `Refund failed for order ${order.orderNumber} (${input.amountPaise} paise)`,
      after: { operationId: input.operationId, status: "failed" },
    });

    throw new RefundRuleError(
      "Razorpay could not complete the refund request.",
      502
    );
  }

  const now = new Date();
  const creditNoteNumber = await allocateCreditNoteNumber();

  const updatedRefund = await Refund.findByIdAndUpdate(
    refundDoc._id,
    {
      $set: {
        razorpayRefundId: rzpRefund.id,
        status: "processed",
        creditNoteNumber,
        processedAt: now,
        failureReason: null,
      },
    },
    { new: true }
  );

  const finalRefund = updatedRefund ?? refundDoc;

  // Generate sequential GST Credit Note PDF.
  let creditNoteBuffer: Buffer | null = null;
  let creditNoteFilename = `${creditNoteNumber}.pdf`;
  try {
    const pdf = await generateCreditNotePdf(order, finalRefund);
    const savedPath = await saveCreditNotePdfToDisk(pdf);
    creditNoteBuffer = pdf.buffer;
    creditNoteFilename = pdf.filename;
    await Refund.updateOne(
      { _id: finalRefund._id },
      { $set: { creditNotePdfPath: savedPath } }
    );
    finalRefund.creditNotePdfPath = savedPath;
  } catch (pdfErr: unknown) {
    logger.error(
      {
        event: "credit_note_pdf_failed",
        orderNumber: order.orderNumber,
        creditNoteNumber,
        errorMessage: pdfErr instanceof Error ? pdfErr.message : String(pdfErr),
      },
      "Failed to generate credit note PDF"
    );
  }

  // Record in PaymentAttempt ledger for reconciliation compatibility.
  await PaymentAttempt.updateOne(
    { idempotencyKey: `refund:${input.operationId}` },
    {
      $setOnInsert: {
        orderId: order._id,
        razorpayOrderId: order.razorpayOrderId ?? "",
        razorpayPaymentId: order.razorpayPaymentId,
        razorpayRefundId: rzpRefund.id,
        type: "refund",
        amountPaise: input.amountPaise,
        currency: "INR",
        status: "refunded",
        reason: input.reason,
        idempotencyKey: `refund:${input.operationId}`,
        initiatedBy: input.actorUserId,
      },
    },
    { upsert: true }
  );

  const orderUpdate =
    remainingAfter === 0
      ? {
          paymentStatus: "refunded" as const,
          orderStatus: "refunded" as const,
          refundedAt: now,
        }
      : {
          paymentStatus: "partially_refunded" as const,
        };

  await Order.updateOne({ _id: order._id }, { $set: orderUpdate });

  await recordAuditLog({
    actorUserId: input.actorUserId,
    actorRole: input.actorRole,
    action: "refund.processed",
    entityType: "order",
    entityId: order._id.toString(),
    requestId: input.requestId,
    summary: `Processed ${finalRefund.type} refund of ${input.amountPaise} paise for order ${order.orderNumber} (CN: ${creditNoteNumber})`,
    after: {
      operationId: input.operationId,
      razorpayRefundId: rzpRefund.id,
      amountPaise: input.amountPaise,
      creditNoteNumber,
      remainingRefundablePaise: remainingAfter,
    },
  });

  const user = await User.findById(order.userId)
    .select({ email: 1, name: 1 })
    .lean();
  if (user?.email) {
    void queueRefundProcessedEmail({
      to: user.email,
      customerName: user.name || order.shippingAddressSnapshot.recipient,
      orderNumber: order.orderNumber,
      orderId: order._id.toString(),
      amountPaise: input.amountPaise,
      creditNoteNumber,
      razorpayRefundId: rzpRefund.id,
      creditNotePdf: creditNoteBuffer
        ? {
            filename: creditNoteFilename,
            contentBase64: creditNoteBuffer.toString("base64"),
            contentType: "application/pdf",
          }
        : undefined,
    });
  }

  logger.info(
    {
      event: "refund_processed",
      orderNumber: order.orderNumber,
      amountPaise: input.amountPaise,
      creditNoteNumber,
      actorRole: input.actorRole,
      requestId: input.requestId,
    },
    "Refund processed and GST credit note generated"
  );

  return {
    reused: false,
    refund: finalRefund,
    remainingRefundablePaise: remainingAfter,
  };
}

/**
 * Reconciles pending Refund records against Razorpay's refunds API window.
 */
export async function reconcilePendingRefunds(hoursBack = 48): Promise<{
  checked: number;
  updated: number;
}> {
  await connectToDatabase();
  const pending = await Refund.find({ status: "pending" }).limit(100).lean();
  if (pending.length === 0) {
    return { checked: 0, updated: 0 };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = nowSec - hoursBack * 3600;
  const rzpList = await fetchRazorpayRefundsForWindow({
    fromUnixSeconds: fromSec,
    toUnixSeconds: nowSec,
    count: 100,
  });

  const byPaymentId = new Map<string, (typeof rzpList.items)[number][]>();
  for (const item of rzpList.items) {
    const arr = byPaymentId.get(item.payment_id) ?? [];
    arr.push(item);
    byPaymentId.set(item.payment_id, arr);
  }

  let updated = 0;
  for (const ref of pending) {
    const matches = byPaymentId.get(ref.razorpayPaymentId) ?? [];
    const match = matches.find(
      (m) => m.amount === ref.amountPaise && m.status === "processed"
    );
    if (match) {
      await Refund.updateOne(
        { _id: ref._id, status: "pending" },
        {
          $set: {
            razorpayRefundId: match.id,
            status: "processed",
            processedAt: new Date(match.created_at * 1000),
          },
        }
      );
      updated += 1;
    }
  }

  return { checked: pending.length, updated };
}
