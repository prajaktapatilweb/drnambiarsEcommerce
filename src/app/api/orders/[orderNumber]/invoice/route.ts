import { NextRequest, NextResponse } from "next/server";
import { apiError, createRequestId, handleRouteError } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { generateOrderInvoicePdf } from "@/lib/invoice-pdf";
import { requireOwnership } from "@/lib/rbac";
import { Order } from "@/models";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const requestId = createRequestId(req);
  const { orderNumber } = await context.params;
  const normalized = orderNumber.trim();
  if (!normalized || normalized.length > 64) {
    return apiError("VALIDATION_ERROR", "Invalid order number.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const order = await Order.findOne({ orderNumber: normalized }).lean();
    if (!order) {
      return apiError("NOT_FOUND", "Order not found.", 404, requestId);
    }

    const ownership = await requireOwnership(
      req,
      order.userId.toString(),
      "super_admin",
      "store_admin",
      "finance_refund_staff"
    );
    if (!ownership.ok) return ownership.response;

    if (order.orderStatus === "awaiting_payment" || !order.paidAt) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        "Invoice is available only after payment is confirmed.",
        422,
        requestId
      );
    }

    const pdf = await generateOrderInvoicePdf(order);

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
    return handleRouteError(error, requestId);
  }
}
