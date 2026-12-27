import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireAdminDevStub } from "@/lib/admin-guard";
import {
  apiError,
  apiJson,
  createRequestId,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { invalidateProductCache } from "@/lib/cache";
import { computeEffectivePricePaise } from "@/lib/pricing";
import { updateVariantSchema } from "@/lib/validators/catalog";
import { PriceHistory, Product, Variant } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid variant ID.", 400, requestId);
  }

  try {
    const raw: unknown = await req.json();
    const parsed = updateVariantSchema.parse(raw);

    await connectToDatabase();
    const existing = await Variant.findById(id).lean();
    if (!existing) {
      return apiError("NOT_FOUND", "Variant not found.", 404, requestId);
    }

    const nextMrp = parsed.mrpPaise ?? existing.mrpPaise;
    const nextSale = parsed.salePricePaise !== undefined ? parsed.salePricePaise : existing.salePricePaise;
    if (nextSale !== null && nextSale > nextMrp) {
      return apiError("VALIDATION_ERROR", "salePricePaise cannot exceed mrpPaise.", 400, requestId);
    }

    const priceChanged =
      existing.mrpPaise !== nextMrp || existing.salePricePaise !== nextSale;

    const updated = await Variant.findByIdAndUpdate(id, { $set: parsed }, { new: true }).lean();
    if (!updated) {
      return apiError("NOT_FOUND", "Variant not found.", 404, requestId);
    }

    const product = await Product.findById(updated.productId).lean();
    if (priceChanged) {
      await PriceHistory.create({
        productId: updated.productId,
        variantId: updated._id,
        mrpPaise: updated.mrpPaise,
        salePricePaise: updated.salePricePaise,
        effectivePricePaise: computeEffectivePricePaise(updated.mrpPaise, updated.salePricePaise),
        changedBy: guard.actor,
        changedAt: new Date(),
      });
    }

    await invalidateProductCache(product ? [product.slug] : []);
    return apiJson({ data: updated });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid variant ID.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const deleted = await Variant.findByIdAndDelete(id).lean();
    if (!deleted) {
      return apiError("NOT_FOUND", "Variant not found.", 404, requestId);
    }
    const product = await Product.findById(deleted.productId).lean();
    await invalidateProductCache(product ? [product.slug] : []);
    return apiJson({ deleted: true, id });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
