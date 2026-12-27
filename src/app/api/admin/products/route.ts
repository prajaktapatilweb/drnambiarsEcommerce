import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireCatalogEditor } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import { apiError, apiJson, handleRouteError } from "@/lib/api-error";
import { invalidateProductCache } from "@/lib/cache";
import { computeEffectivePricePaise } from "@/lib/pricing";
import { createProductSchema } from "@/lib/validators/catalog";
import { Category, PriceHistory, Product } from "@/models";

export async function GET(req: NextRequest) {
  const guard = await requireCatalogEditor(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

  try {
    await connectToDatabase();
    const products = await Product.find().sort({ createdAt: -1 }).lean();
    return apiJson({ data: products });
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
    const parsed = createProductSchema.parse(raw);

    await connectToDatabase();
    const category = await Category.findById(parsed.categoryId).lean();
    if (!category) {
      return apiError("NOT_FOUND", "Referenced category not found.", 404, requestId);
    }

    const created = await Product.create({
      slug: parsed.slug,
      sku: parsed.sku,
      categoryId: parsed.categoryId,
      name: parsed.name,
      description: parsed.description ?? "",
      productType: parsed.productType,
      status: "draft",
      approvedBy: null,
      approvedAt: null,
      manufacturer: parsed.manufacturer,
      licenceNumber: parsed.licenceNumber ?? "",
      ingredients: parsed.ingredients ?? [],
      dosage: parsed.dosage ?? "",
      warnings: parsed.warnings ?? "",
      countryOfOrigin: parsed.countryOfOrigin,
      hsnCode: parsed.hsnCode ?? "",
      gstPercent: parsed.gstPercent,
      mrpPaise: parsed.mrpPaise,
      salePricePaise: parsed.salePricePaise ?? null,
      allowCouponOnSale: parsed.allowCouponOnSale,
      images: [],
      isActive: parsed.isActive ?? true,
    });

    await PriceHistory.create({
      productId: created._id,
      variantId: null,
      mrpPaise: created.mrpPaise,
      salePricePaise: created.salePricePaise,
      effectivePricePaise: computeEffectivePricePaise(created.mrpPaise, created.salePricePaise),
      changedBy: guard.session.email,
      changedAt: new Date(),
    });

    await invalidateProductCache([created.slug]);
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "product.create",
      entityType: "product",
      entityId: created._id.toString(),
      requestId,
      summary: `Created draft product SKU ${created.sku}`,
      after: {
        sku: created.sku,
        status: created.status,
        mrpPaise: created.mrpPaise,
        salePricePaise: created.salePricePaise,
      },
    });
    return apiJson({ data: created }, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
