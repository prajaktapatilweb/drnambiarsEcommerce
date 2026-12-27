import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { requireRole } from "@/lib/rbac";
import { RefundRuleError, initiateOrderRefund } from "@/lib/refunds";
import { adminRefundInputSchema } from "@/lib/validators/orders";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  // Strictly enforce finance_refund_staff / super_admin RBAC only.
  const auth = await requireRole(req, "super_admin", "finance_refund_staff");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid order ID.", 400, auth.requestId);
  }

  try {
    const rawBody: unknown = await req.json();
    const input = adminRefundInputSchema.parse(rawBody);

    const result = await initiateOrderRefund({
      orderId: id,
      operationId: input.operationId,
      amountPaise: input.amountPaise,
      reason: input.reason,
      returnRequestId: input.returnRequestId,
      actorUserId: auth.session.userId,
      actorRole: auth.session.role,
      requestId: auth.requestId,
    });

    return apiJson(
      {
        reused: result.reused,
        refund: {
          id: result.refund._id.toString(),
          operationId: result.refund.operationId,
          orderId: result.refund.orderId.toString(),
          orderNumber: result.refund.orderNumber,
          razorpayRefundId: result.refund.razorpayRefundId,
          amountPaise: result.refund.amountPaise,
          currency: result.refund.currency,
          type: result.refund.type,
          status: result.refund.status,
          creditNoteNumber: result.refund.creditNoteNumber,
          processedAt: result.refund.processedAt
            ? result.refund.processedAt.toISOString()
            : null,
        },
        remainingRefundablePaise: result.remainingRefundablePaise,
      },
      result.reused ? 200 : 201
    );
  } catch (error: unknown) {
    if (error instanceof RefundRuleError) {
      const code =
        error.status === 403
          ? "FORBIDDEN"
          : error.status === 404
            ? "NOT_FOUND"
            : error.status === 409
              ? "CONFLICT"
              : error.status >= 500
                ? "INTERNAL_ERROR"
                : "BUSINESS_RULE_ERROR";
      return apiError(code, error.message, error.status, auth.requestId);
    }
    return handleRouteError(error, auth.requestId);
  }
}
