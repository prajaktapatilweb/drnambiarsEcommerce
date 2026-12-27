import { NextRequest } from "next/server";
import { apiJson, handleRouteError } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { requireRole } from "@/lib/rbac";
import { ReturnRequest } from "@/models";

export async function GET(req: NextRequest) {
  const auth = await requireRole(
    req,
    "super_admin",
    "store_admin",
    "order_shipping_staff",
    "finance_refund_staff",
    "support_staff"
  );
  if (!auth.ok) return auth.response;

  try {
    const statusParam = req.nextUrl.searchParams.get("status")?.trim();
    const filter: Record<string, unknown> = {};
    if (
      statusParam &&
      statusParam !== "all" &&
      [
        "requested",
        "approved",
        "received",
        "inspected_restocked",
        "inspected_damaged",
        "rejected",
      ].includes(statusParam)
    ) {
      filter.status = statusParam;
    }

    await connectToDatabase();
    const rows = await ReturnRequest.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return apiJson({
      returns: rows.map((row) => ({
        id: row._id.toString(),
        orderId: row.orderId.toString(),
        orderNumber: row.orderNumber,
        status: row.status,
        reason: row.reason,
        evidence: row.evidence,
        items: row.items.map((item) => ({
          sku: item.sku,
          title: item.title,
          qty: item.qty,
        })),
        restockCompleted: row.restockCompleted,
        inspectionNotes: row.inspectionNotes,
        createdAt: row.createdAt.toISOString(),
        receivedAt: row.receivedAt ? row.receivedAt.toISOString() : null,
        inspectedAt: row.inspectedAt ? row.inspectedAt.toISOString() : null,
      })),
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
