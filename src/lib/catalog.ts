import mongoose from "mongoose";
import { connectToDatabase } from "./db";
import { CACHE_KEYS, readCatalogCache, writeCatalogCache } from "./cache";
import { computeEffectivePricePaise } from "./pricing";
import {
  Batch,
  Category,
  PriceHistory,
  Product,
  Variant,
  type IIngredient,
  type IProductImage,
  type ProductType,
} from "@/models";

export interface PublicCategoryDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
}

export interface PublicProductCardDTO {
  id: string;
  slug: string;
  sku: string;
  categorySlug: string;
  categoryName: string;
  name: string;
  productType: ProductType;
  mrpPaise: number;
  salePricePaise: number | null;
  lowestPrior30dPaise: number | null;
  countryOfOrigin: string;
  primaryImage: IProductImage | null;
  inStock: boolean;
}

export interface PublicVariantDTO {
  id: string;
  sku: string;
  label: string;
  mrpPaise: number;
  salePricePaise: number | null;
  lowestPrior30dPaise: number | null;
  weightGrams: number;
  availableQty: number;
  nearestExpiryDate: string | null;
}

export interface PublicProductDetailDTO extends PublicProductCardDTO {
  description: string;
  manufacturer: string;
  licenceNumber: string;
  ingredients: IIngredient[];
  dosage: string;
  warnings: string;
  hsnCode: string;
  gstPercent: number;
  allowCouponOnSale: boolean;
  images: IProductImage[];
  nearestExpiryDate: string | null;
  variants: PublicVariantDTO[];
}

export interface PublicCatalogPageDTO {
  items: PublicProductCardDTO[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  error?: string;
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function computeLowestPrior30d(
  historyEntries: Array<{ effectivePricePaise: number; changedAt: Date }>,
  currentMrp: number,
  currentSale: number | null
): number | null {
  if (currentSale === null || currentSale >= currentMrp) {
    return null;
  }
  const cutoff = Date.now() - THIRTY_DAYS_MS;
  const recentPrices = historyEntries
    .filter((entry) => new Date(entry.changedAt).getTime() >= cutoff)
    .map((entry) => entry.effectivePricePaise);

  if (recentPrices.length === 0) {
    return currentMrp;
  }
  return Math.min(...recentPrices);
}

/**
 * Normalizes uploaded image path for local dev serving via /api/uploads/<uuid>.webp
 * while staying compatible with Nginx /uploads/<uuid>.webp in production.
 */
export function resolvePublicImageSrc(rawPath: string): string {
  if (rawPath.startsWith("/uploads/")) {
    return `/api${rawPath}`;
  }
  return rawPath;
}

export async function getPublicCategories(): Promise<PublicCategoryDTO[]> {
  const cached = await readCatalogCache<PublicCategoryDTO[]>(CACHE_KEYS.categoriesAll);
  if (cached) return cached;

  try {
    await connectToDatabase();
    const docs = await Category.find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 })
      .select({ slug: 1, name: 1, description: 1, sortOrder: 1 })
      .lean();

    const result: PublicCategoryDTO[] = docs.map((d) => ({
      id: d._id.toString(),
      slug: d.slug,
      name: d.name,
      description: d.description,
      sortOrder: d.sortOrder,
    }));

    await writeCatalogCache(CACHE_KEYS.categoriesAll, result);
    return result;
  } catch {
    return [];
  }
}

export async function getPublicCatalogProducts(params: {
  categorySlug?: string;
  q?: string;
  page?: number;
  limit?: number;
}): Promise<PublicCatalogPageDTO> {
  const categorySlug = (params.categorySlug ?? "").trim().toLowerCase();
  const q = (params.q ?? "").trim();
  const page = Math.max(1, Math.trunc(params.page ?? 1));
  const limit = Math.min(24, Math.max(1, Math.trunc(params.limit ?? 12)));

  const cacheKey = CACHE_KEYS.productsList(categorySlug, q, page, limit);
  const cached = await readCatalogCache<PublicCatalogPageDTO>(cacheKey);
  if (cached) return cached;

  try {
    await connectToDatabase();

    // Always enforce published + active only; never expose draft or approved products.
    const filter: Record<string, unknown> = {
      status: "published",
      isActive: true,
    };

    const categories = await getPublicCategories();
    const categoryById = new Map(categories.map((c) => [c.id, c]));

    if (categorySlug) {
      const matched = categories.find((c) => c.slug === categorySlug);
      if (!matched) {
        return { items: [], total: 0, page, limit, totalPages: 0 };
      }
      filter.categoryId = matched.id;
    }

    if (q.length > 0) {
      const safeEscaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = mongoose.trusted([
        { name: mongoose.trusted({ $regex: safeEscaped, $options: "i" }) },
        { sku: mongoose.trusted({ $regex: safeEscaped, $options: "i" }) },
      ]);
    }

    const skip = (page - 1) * limit;
    const [total, products] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select({
          slug: 1,
          sku: 1,
          categoryId: 1,
          name: 1,
          productType: 1,
          mrpPaise: 1,
          salePricePaise: 1,
          countryOfOrigin: 1,
          images: 1,
        })
        .lean(),
    ]);

    if (products.length === 0) {
      const emptyResult: PublicCatalogPageDTO = {
        items: [],
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
      await writeCatalogCache(cacheKey, emptyResult);
      return emptyResult;
    }

    // Batched lookups (zero N+1 queries)
    const productIds = products.map((p) => p._id);
    const cutoffDate = new Date(Date.now() - THIRTY_DAYS_MS);
    const now = new Date();

    const [batches, histories] = await Promise.all([
      Batch.find({
        productId: mongoose.trusted({ $in: productIds }),
        isActive: true,
        expiryDate: mongoose.trusted({ $gt: now }),
      })
        .select({ productId: 1, stockQty: 1, reservedQty: 1 })
        .lean(),
      PriceHistory.find({
        productId: mongoose.trusted({ $in: productIds }),
        variantId: null,
        changedAt: mongoose.trusted({ $gte: cutoffDate }),
      })
        .select({ productId: 1, effectivePricePaise: 1, changedAt: 1 })
        .lean(),
    ]);

    const stockByProduct = new Map<string, number>();
    for (const b of batches) {
      const key = b.productId.toString();
      const available = Math.max(0, b.stockQty - b.reservedQty);
      stockByProduct.set(key, (stockByProduct.get(key) ?? 0) + available);
    }

    const historyByProduct = new Map<string, Array<{ effectivePricePaise: number; changedAt: Date }>>();
    for (const h of histories) {
      const key = h.productId.toString();
      const list = historyByProduct.get(key) ?? [];
      list.push({ effectivePricePaise: h.effectivePricePaise, changedAt: h.changedAt });
      historyByProduct.set(key, list);
    }

    const items: PublicProductCardDTO[] = products.map((p) => {
      const pid = p._id.toString();
      const cat = categoryById.get(p.categoryId.toString());
      const firstImage = p.images[0]
        ? {
            path: resolvePublicImageSrc(p.images[0].path),
            alt: p.images[0].alt,
            sortOrder: p.images[0].sortOrder,
          }
        : null;

      return {
        id: pid,
        slug: p.slug,
        sku: p.sku,
        categorySlug: cat?.slug ?? "",
        categoryName: cat?.name ?? "Catalog",
        name: p.name,
        productType: p.productType,
        mrpPaise: p.mrpPaise,
        salePricePaise: p.salePricePaise,
        lowestPrior30dPaise: computeLowestPrior30d(
          historyByProduct.get(pid) ?? [],
          p.mrpPaise,
          p.salePricePaise
        ),
        countryOfOrigin: p.countryOfOrigin,
        primaryImage: firstImage,
        inStock: (stockByProduct.get(pid) ?? 0) > 0,
      };
    });

    const result: PublicCatalogPageDTO = {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
    await writeCatalogCache(cacheKey, result);
    return result;
  } catch {
    return {
      items: [],
      total: 0,
      page,
      limit,
      totalPages: 0,
      error: "Catalog is temporarily unavailable. Please try again shortly.",
    };
  }
}

export async function getPublicProductBySlug(
  slug: string
): Promise<PublicProductDetailDTO | null> {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return null;

  const cacheKey = CACHE_KEYS.productBySlug(normalized);
  const cached = await readCatalogCache<PublicProductDetailDTO>(cacheKey);
  if (cached) return cached;

  try {
    await connectToDatabase();

    // Strictly return published + active products only.
    const product = await Product.findOne({
      slug: normalized,
      status: "published",
      isActive: true,
    }).lean();

    if (!product) return null;

    const cutoffDate = new Date(Date.now() - THIRTY_DAYS_MS);
    const now = new Date();

    const [category, variants, batches, histories] = await Promise.all([
      Category.findById(product.categoryId).select({ slug: 1, name: 1 }).lean(),
      Variant.find({ productId: product._id, isActive: true }).sort({ mrpPaise: 1 }).lean(),
      Batch.find({
        productId: product._id,
        isActive: true,
        expiryDate: mongoose.trusted({ $gt: now }),
      })
        .sort({ expiryDate: 1 })
        .select({ variantId: 1, stockQty: 1, reservedQty: 1, expiryDate: 1 })
        .lean(),
      PriceHistory.find({
        productId: product._id,
        changedAt: mongoose.trusted({ $gte: cutoffDate }),
      })
        .select({ variantId: 1, effectivePricePaise: 1, changedAt: 1 })
        .lean(),
    ]);

    const productHistories = histories.filter((h) => h.variantId === null);
    const batchByVariant = new Map<string, Array<{ available: number; expiryDate: Date }>>();
    let totalProductAvailable = 0;
    let nearestProductExpiry: Date | null = null;

    for (const b of batches) {
      const avail = Math.max(0, b.stockQty - b.reservedQty);
      totalProductAvailable += avail;
      if (!nearestProductExpiry || b.expiryDate.getTime() < nearestProductExpiry.getTime()) {
        nearestProductExpiry = b.expiryDate;
      }
      const vid = b.variantId.toString();
      const list = batchByVariant.get(vid) ?? [];
      list.push({ available: avail, expiryDate: b.expiryDate });
      batchByVariant.set(vid, list);
    }

    const variantDTOs: PublicVariantDTO[] = variants.map((v) => {
      const vid = v._id.toString();
      const vBatches = batchByVariant.get(vid) ?? [];
      const availableQty = vBatches.reduce((sum, item) => sum + item.available, 0);
      const nearestExpiry = vBatches[0]?.expiryDate ?? null;
      const vHistories = histories.filter((h) => h.variantId?.toString() === vid);

      return {
        id: vid,
        sku: v.sku,
        label: v.label,
        mrpPaise: v.mrpPaise,
        salePricePaise: v.salePricePaise,
        lowestPrior30dPaise: computeLowestPrior30d(
          vHistories.length > 0
            ? vHistories
            : [
                {
                  effectivePricePaise: computeEffectivePricePaise(v.mrpPaise, v.salePricePaise),
                  changedAt: new Date(),
                },
              ],
          v.mrpPaise,
          v.salePricePaise
        ),
        weightGrams: v.weightGrams,
        availableQty,
        nearestExpiryDate: nearestExpiry ? nearestExpiry.toISOString() : null,
      };
    });

    const mappedImages = [...product.images]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((img) => ({
        path: resolvePublicImageSrc(img.path),
        alt: img.alt,
        sortOrder: img.sortOrder,
      }));

    const detail: PublicProductDetailDTO = {
      id: product._id.toString(),
      slug: product.slug,
      sku: product.sku,
      categorySlug: category?.slug ?? "",
      categoryName: category?.name ?? "Catalog",
      name: product.name,
      description: product.description,
      productType: product.productType,
      manufacturer: product.manufacturer,
      licenceNumber: product.licenceNumber,
      ingredients: product.ingredients,
      dosage: product.dosage,
      warnings: product.warnings,
      countryOfOrigin: product.countryOfOrigin,
      hsnCode: product.hsnCode,
      gstPercent: product.gstPercent,
      mrpPaise: product.mrpPaise,
      salePricePaise: product.salePricePaise,
      lowestPrior30dPaise: computeLowestPrior30d(
        productHistories,
        product.mrpPaise,
        product.salePricePaise
      ),
      allowCouponOnSale: product.allowCouponOnSale,
      primaryImage: mappedImages[0] ?? null,
      images: mappedImages,
      inStock: totalProductAvailable > 0,
      nearestExpiryDate: nearestProductExpiry ? nearestProductExpiry.toISOString() : null,
      variants: variantDTOs,
    };

    await writeCatalogCache(cacheKey, detail);
    return detail;
  } catch {
    return null;
  }
}
