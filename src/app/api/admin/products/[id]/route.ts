import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireCatalogEditor } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { invalidateProductCache } from "@/lib/cache";
import { computeEffectivePricePaise } from "@/lib/pricing";
import { updateProductSchema } from "@/lib/validators/catalog";
import { Category, PriceHistory, Product } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, { params }: RouteParams) {
  const guard = await requireCatalogEditor(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid product ID.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const product = await Product.findById(id).lean();
    if (!product) {
      return apiError("NOT_FOUND", "Product not found.", 404, requestId);
    }
    const priceHistory = await PriceHistory.find({ productId: id, variantId: null })
      .sort({ changedAt: -1 })
      .limit(20)
      .lean();
    return apiJson({ data: { ...product, priceHistory } });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const guard = await requireCatalogEditor(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid product ID.", 400, requestId);
  }

  try {
    const raw: unknown = await req.json();
    const parsed = updateProductSchema.parse(raw);

    await connectToDatabase();
    const existing = await Product.findById(id).lean();
    if (!existing) {
      return apiError("NOT_FOUND", "Product not found.", 404, requestId);
    }

    if (parsed.categoryId) {
      const cat = await Category.findById(parsed.categoryId).lean();
      if (!cat) {
        return apiError("NOT_FOUND", "Referenced category not found.", 404, requestId);
      }
    }

    const nextMrp = parsed.mrpPaise ?? existing.mrpPaise;
    const nextSale = parsed.salePricePaise !== undefined ? parsed.salePricePaise : existing.salePricePaise;
    if (nextSale !== null && nextSale > nextMrp) {
      return apiError("VALIDATION_ERROR", "salePricePaise cannot exceed mrpPaise.", 400, requestId);
    }

    const priceChanged =
      existing.mrpPaise !== nextMrp || existing.salePricePaise !== nextSale;

    const updated = await Product.findByIdAndUpdate(
      id,
      { $set: parsed },
      { new: true }
    ).lean();

    if (!updated) {
      return apiError("NOT_FOUND", "Product not found.", 404, requestId);
    }

    if (priceChanged) {
      await PriceHistory.create({
        productId: updated._id,
        variantId: null,
        mrpPaise: updated.mrpPaise,
        salePricePaise: updated.salePricePaise,
        effectivePricePaise: computeEffectivePricePaise(updated.mrpPaise, updated.salePricePaise),
        changedBy: guard.session.email,
        changedAt: new Date(),
      });
    }

    await invalidateProductCache([existing.slug, updated.slug]);
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: priceChanged ? "product.price_update" : "product.update",
      entityType: "product",
      entityId: id,
      requestId,
      summary: priceChanged
        ? `Updated pricing for SKU ${updated.sku}`
        : `Updated product SKU ${updated.sku}`,
      before: {
        mrpPaise: existing.mrpPaise,
        salePricePaise: existing.salePricePaise,
        isActive: existing.isActive,
      },
      after: {
        mrpPaise: updated.mrpPaise,
        salePricePaise: updated.salePricePaise,
        isActive: updated.isActive,
      },
    });
    return apiJson({ data: updated });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const guard = await requireCatalogEditor(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid product ID.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const deleted = await Product.findByIdAndDelete(id).lean();
    if (!deleted) {
      return apiError("NOT_FOUND", "Product not found.", 404, requestId);
    }

    await invalidateProductCache([deleted.slug]);
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "product.delete",
      entityType: "product",
      entityId: id,
      requestId,
      summary: `Deleted product SKU ${deleted.sku}`,
      before: { sku: deleted.sku, status: deleted.status },
    });
    return apiJson({ deleted: true, id });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
