import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireStoreAdmin } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { invalidateProductCache } from "@/lib/cache";
import { approveProductSchema } from "@/lib/validators/catalog";
import { Product } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  const guard = await requireStoreAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid product ID.", 400, requestId);
  }

  try {
    const raw: unknown = await req.json();
    const parsed = approveProductSchema.parse(raw);

    await connectToDatabase();
    const product = await Product.findById(id);
    if (!product) {
      return apiError("NOT_FOUND", "Product not found.", 404, requestId);
    }

    if (product.status === "published") {
      return apiError(
        "BUSINESS_RULE_ERROR",
        "Unpublish the product before re-approving.",
        422,
        requestId
      );
    }

    const previousStatus = product.status;
    product.status = "approved";
    product.approvedBy = parsed.approvedBy;
    product.approvedAt = new Date();
    await product.save();

    await invalidateProductCache([product.slug]);
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "product.approve",
      entityType: "product",
      entityId: id,
      requestId,
      summary: `Approved product SKU ${product.sku}`,
      before: { status: previousStatus },
      after: { status: product.status, approvedBy: product.approvedBy },
    });
    return apiJson({ data: product });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
