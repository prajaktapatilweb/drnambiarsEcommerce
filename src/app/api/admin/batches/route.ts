import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireCatalogEditor } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import { apiError, apiJson, handleRouteError } from "@/lib/api-error";
import { invalidateProductCache } from "@/lib/cache";
import { createBatchSchema } from "@/lib/validators/catalog";
import { Batch, Product, Variant } from "@/models";

export async function GET(req: NextRequest) {
  const guard = await requireCatalogEditor(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

  try {
    await connectToDatabase();
    const batches = await Batch.find().sort({ expiryDate: 1 }).lean();
    return apiJson({ data: batches });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireCatalogEditor(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

  try {
    const raw: unknown = await req.json();
    const parsed = createBatchSchema.parse(raw);

    await connectToDatabase();
    const [product, variant] = await Promise.all([
      Product.findById(parsed.productId).lean(),
      Variant.findById(parsed.variantId).lean(),
    ]);

    if (!product || !variant) {
      return apiError("NOT_FOUND", "Referenced product or variant not found.", 404, requestId);
    }

    const created = await Batch.create({
      productId: parsed.productId,
      variantId: parsed.variantId,
      batchNumber: parsed.batchNumber,
      mfgDate: new Date(parsed.mfgDate),
      expiryDate: new Date(parsed.expiryDate),
      stockQty: parsed.stockQty,
      reservedQty: 0,
      lowStockThreshold: parsed.lowStockThreshold ?? 10,
      isActive: parsed.isActive ?? true,
    });

    await invalidateProductCache([product.slug]);
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "batch.create",
      entityType: "batch",
      entityId: created._id.toString(),
      requestId,
      summary: `Created batch ${created.batchNumber}`,
      after: { batchNumber: created.batchNumber, stockQty: created.stockQty },
    });
    return apiJson({ data: created }, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
