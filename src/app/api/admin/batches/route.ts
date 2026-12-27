import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireAdminDevStub } from "@/lib/admin-guard";
import { apiError, apiJson, createRequestId, handleRouteError } from "@/lib/api-error";
import { invalidateProductCache } from "@/lib/cache";
import { createBatchSchema } from "@/lib/validators/catalog";
import { Batch, Product, Variant } from "@/models";

export async function GET(req: NextRequest) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);

  try {
    await connectToDatabase();
    const batches = await Batch.find().sort({ expiryDate: 1 }).lean();
    return apiJson({ data: batches });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(req: NextRequest) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);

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
    return apiJson({ data: created }, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
