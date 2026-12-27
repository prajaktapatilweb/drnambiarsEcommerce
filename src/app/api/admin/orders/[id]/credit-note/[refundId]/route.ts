import { NextRequest, NextResponse } from "next/server";
import { apiError, handleRouteError, isValidObjectId } from "@/lib/api-error";
import { generateCreditNotePdf } from "@/lib/credit-note-pdf";
import { connectToDatabase } from "@/lib/db";
import { requireRole } from "@/lib/rbac";
import { Order, Refund } from "@/models";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; refundId: string }> }
) {
  const auth = await requireRole(
    req,
    "super_admin",
    "store_admin",
    "finance_refund_staff"
  );
  if (!auth.ok) return auth.response;

  const { id, refundId } = await context.params;
  if (!isValidObjectId(id) || !isValidObjectId(refundId)) {
    return apiError("INVALID_ID", "Invalid order or refund ID.", 400, auth.requestId);
  }

  try {
    await connectToDatabase();
    const [order, refund] = await Promise.all([
      Order.findById(id).lean(),
      Refund.findOne({ _id: refundId, orderId: id }).lean(),
    ]);

    if (!order || !refund) {
      return apiError("NOT_FOUND", "Refund or order not found.", 404, auth.requestId);
    }

    if (refund.status !== "processed" || !refund.creditNoteNumber) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        "Credit note is available only for processed refunds.",
        422,
        auth.requestId
      );
    }

    const pdf = await generateCreditNotePdf(order, refund);

    return new NextResponse(new Uint8Array(pdf.buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${pdf.filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
