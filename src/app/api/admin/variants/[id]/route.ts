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
import { updateVariantSchema } from "@/lib/validators/catalog";
import { PriceHistory, Product, Variant } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const guard = await requireCatalogEditor(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;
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
        changedBy: guard.session.email,
        changedAt: new Date(),
      });
    }

    await invalidateProductCache(product ? [product.slug] : []);
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: priceChanged ? "variant.price_update" : "variant.update",
      entityType: "variant",
      entityId: id,
      requestId,
      summary: priceChanged
        ? `Updated pricing for variant SKU ${updated.sku}`
        : `Updated variant SKU ${updated.sku}`,
      before: { mrpPaise: existing.mrpPaise, salePricePaise: existing.salePricePaise },
      after: { mrpPaise: updated.mrpPaise, salePricePaise: updated.salePricePaise },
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
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "variant.delete",
      entityType: "variant",
      entityId: id,
      requestId,
      summary: `Deleted variant SKU ${deleted.sku}`,
      before: { sku: deleted.sku },
    });
    return apiJson({ deleted: true, id });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
