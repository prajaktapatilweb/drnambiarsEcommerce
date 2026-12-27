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
import { createVariantSchema } from "@/lib/validators/catalog";
import { PriceHistory, Product, Variant } from "@/models";

export async function GET(req: NextRequest) {
  const guard = await requireCatalogEditor(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

  try {
    await connectToDatabase();
    const productId = req.nextUrl.searchParams.get("productId");
    const filter: { productId?: string } = {};
    if (productId) {
      if (!isValidObjectId(productId)) {
        return apiError("INVALID_ID", "Invalid productId.", 400, requestId);
      }
      filter.productId = productId;
    }
    const variants = await Variant.find(filter).sort({ createdAt: -1 }).lean();
    return apiJson({ data: variants });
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
    const parsed = createVariantSchema.parse(raw);

    await connectToDatabase();
    const product = await Product.findById(parsed.productId).lean();
    if (!product) {
      return apiError("NOT_FOUND", "Referenced product not found.", 404, requestId);
    }

    const created = await Variant.create({
      productId: parsed.productId,
      sku: parsed.sku,
      label: parsed.label,
      mrpPaise: parsed.mrpPaise,
      salePricePaise: parsed.salePricePaise ?? null,
      weightGrams: parsed.weightGrams,
      isActive: parsed.isActive ?? true,
    });

    await PriceHistory.create({
      productId: product._id,
      variantId: created._id,
      mrpPaise: created.mrpPaise,
      salePricePaise: created.salePricePaise,
      effectivePricePaise: computeEffectivePricePaise(created.mrpPaise, created.salePricePaise),
      changedBy: guard.session.email,
      changedAt: new Date(),
    });

    await invalidateProductCache([product.slug]);
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "variant.create",
      entityType: "variant",
      entityId: created._id.toString(),
      requestId,
      summary: `Created variant SKU ${created.sku}`,
      after: { sku: created.sku, mrpPaise: created.mrpPaise, salePricePaise: created.salePricePaise },
    });
    return apiJson({ data: created }, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
