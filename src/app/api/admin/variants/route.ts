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
import { createVariantSchema } from "@/lib/validators/catalog";
import { PriceHistory, Product, Variant } from "@/models";

export async function GET(req: NextRequest) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);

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
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);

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
      changedBy: guard.actor,
      changedAt: new Date(),
    });

    await invalidateProductCache([product.slug]);
    return apiJson({ data: created }, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
