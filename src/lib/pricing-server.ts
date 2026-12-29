import mongoose from "mongoose";
import { connectToDatabase } from "./db";
import { resolvePublicImageSrc } from "./catalog";
import {
  calculateCartPricing,
  computeEffectivePricePaise,
  type CouponCandidate,
  type DeliveryChargeRuleCandidate,
  type PricingInputLine,
  type PricingResult,
} from "./pricing";
import {
  Batch,
  Coupon,
  DeliveryCharge,
  PriceHistory,
  Product,
  Variant,
  type ICartItem,
} from "@/models";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function getSellerStateFromEnv(): string | null {
  const raw = process.env.SELLER_STATE?.trim();
  return raw && raw.length > 0 ? raw : null;
}

/**
 * Loads live MongoDB product, variant, batch stock/expiry, price history,
 * coupon, and delivery charge records (NEVER from Valkey) and delegates
 * all arithmetic to the pure integer-paise pricing engine.
 */
export async function calculateCartPricingFromDb(params: {
  items: ICartItem[];
  couponCode: string | null;
  userId?: string;
  buyerState?: string | null;
  buyerPincode?: string | null;
}): Promise<PricingResult> {
  await connectToDatabase();

  const now = new Date();
  const sellerState = getSellerStateFromEnv();

  if (params.items.length === 0) {
    return calculateCartPricing({
      lines: [],
      coupon: null,
      requestedCouponCode: params.couponCode,
      deliveryRules: [],
      sellerState,
      buyerState: params.buyerState ?? null,
      buyerPincode: params.buyerPincode ?? null,
      now,
    });
  }

  const productIds = Array.from(
    new Set(params.items.map((item) => item.productId.toString()))
  ).map((id) => new mongoose.Types.ObjectId(id));

  const variantIds = Array.from(
    new Set(params.items.map((item) => item.variantId.toString()))
  ).map((id) => new mongoose.Types.ObjectId(id));

  const cutoffDate = new Date(now.getTime() - THIRTY_DAYS_MS);
  const normalizedCouponCode = params.couponCode?.trim().toUpperCase() || null;

  const [products, variants, batches, histories, deliveryDocs, couponDoc] =
    await Promise.all([
      Product.find({ _id: mongoose.trusted({ $in: productIds }) }).lean(),
      Variant.find({ _id: mongoose.trusted({ $in: variantIds }) }).lean(),
      Batch.find({
        variantId: mongoose.trusted({ $in: variantIds }),
        isActive: true,
        expiryDate: mongoose.trusted({ $gt: now }),
      })
        .sort({ expiryDate: 1 })
        .lean(),
      PriceHistory.find({
        variantId: mongoose.trusted({ $in: variantIds }),
        changedAt: mongoose.trusted({ $gte: cutoffDate }),
      })
        .select({ variantId: 1, effectivePricePaise: 1 })
        .lean(),
      DeliveryCharge.find({ isActive: true }).lean(),
      normalizedCouponCode
        ? Coupon.findOne({ code: normalizedCouponCode }).lean()
        : Promise.resolve(null),
    ]);

  const productById = new Map(products.map((p) => [p._id.toString(), p]));
  const variantById = new Map(variants.map((v) => [v._id.toString(), v]));

  const batchesByVariant = new Map<
    string,
    { availableQty: number; nearestExpiry: Date | null; hasActiveBatch: boolean }
  >();
  for (const batch of batches) {
    const vid = batch.variantId.toString();
    const existing = batchesByVariant.get(vid) ?? {
      availableQty: 0,
      nearestExpiry: null,
      hasActiveBatch: false,
    };
    const avail = Math.max(0, batch.stockQty - batch.reservedQty);
    existing.availableQty += avail;
    existing.hasActiveBatch = true;
    if (
      !existing.nearestExpiry ||
      batch.expiryDate.getTime() < existing.nearestExpiry.getTime()
    ) {
      existing.nearestExpiry = batch.expiryDate;
    }
    batchesByVariant.set(vid, existing);
  }

  const lowestHistoryByVariant = new Map<string, number>();
  for (const h of histories) {
    if (!h.variantId) continue;
    const vid = h.variantId.toString();
    const prev = lowestHistoryByVariant.get(vid);
    if (prev === undefined || h.effectivePricePaise < prev) {
      lowestHistoryByVariant.set(vid, h.effectivePricePaise);
    }
  }

  const lines: PricingInputLine[] = [];
  for (const item of params.items) {
    const pid = item.productId.toString();
    const vid = item.variantId.toString();
    const product = productById.get(pid);
    const variant = variantById.get(vid);

    if (!product || !variant || variant.productId.toString() !== pid) {
      continue;
    }

    const batchInfo = batchesByVariant.get(vid) ?? {
      availableQty: 0,
      nearestExpiry: null,
      hasActiveBatch: false,
    };

    const effective = computeEffectivePricePaise(
      variant.mrpPaise,
      variant.salePricePaise
    );
    const isReduced = effective < variant.mrpPaise;
    const lowestPrior30dPaise = isReduced
      ? Math.min(lowestHistoryByVariant.get(vid) ?? variant.mrpPaise, effective)
      : null;

    const firstImg = [...product.images].sort((a, b) => a.sortOrder - b.sortOrder)[0];

    lines.push({
      productId: pid,
      productSlug: product.slug,
      productName: product.name,
      sku: variant.sku,
      variantId: vid,
      variantLabel: variant.label,
      imagePath: firstImg ? resolvePublicImageSrc(firstImg.path) : null,
      imageAlt: firstImg?.alt ?? product.name,
      productStatus: product.status,
      productIsActive: product.isActive,
      variantIsActive: variant.isActive,
      hsnCode: product.hsnCode,
      gstPercent: product.gstPercent,
      mrpPaise: variant.mrpPaise,
      salePricePaise: variant.salePricePaise,
      lowestPrior30dPaise,
      allowCouponOnSale: product.allowCouponOnSale,
      requestedQty: item.qty,
      availableStockQty: batchInfo.availableQty,
      nearestExpiryDate: batchInfo.nearestExpiry
        ? batchInfo.nearestExpiry.toISOString()
        : null,
      hasActiveUnexpiredBatch: batchInfo.hasActiveBatch,
    });
  }

  const deliveryRules: DeliveryChargeRuleCandidate[] = deliveryDocs.map((d) => ({
    zone: d.zone,
    state: d.state,
    pincodePrefix: d.pincodePrefix,
    feePaise: d.feePaise,
    freeAbovePaise: d.freeAbovePaise,
    isActive: d.isActive,
  }));

  // Per-user coupon usage count will be queried against Orders in Phase 4B once Orders model exists.
  const couponCandidate: CouponCandidate | null = couponDoc
    ? {
        code: couponDoc.code,
        type: couponDoc.type,
        value: couponDoc.value,
        minOrderPaise: couponDoc.minOrderPaise,
        maxDiscountPaise: couponDoc.maxDiscountPaise,
        startsAt: couponDoc.startsAt,
        endsAt: couponDoc.endsAt,
        usageLimit: couponDoc.usageLimit,
        usedCount: couponDoc.usedCount,
        perUserLimit: couponDoc.perUserLimit,
        userUsageCount: 0,
        isActive: couponDoc.isActive,
      }
    : null;

  return calculateCartPricing({
    lines,
    coupon: couponCandidate,
    requestedCouponCode: normalizedCouponCode,
    deliveryRules,
    sellerState,
    buyerState: params.buyerState ?? null,
    buyerPincode: params.buyerPincode ?? null,
    now,
  });
}

/**
 * Queries live unexpired batch stock for a single variant from MongoDB.
 */
export async function getLiveVariantAvailableStock(
  variantId: string
): Promise<{ availableQty: number; hasActiveBatch: boolean }> {
  await connectToDatabase();
  const now = new Date();
  const batches = await Batch.find({
    variantId: new mongoose.Types.ObjectId(variantId),
    isActive: true,
    expiryDate: mongoose.trusted({ $gt: now }),
  })
    .select({ stockQty: 1, reservedQty: 1 })
    .lean();

  let availableQty = 0;
  for (const b of batches) {
    availableQty += Math.max(0, b.stockQty - b.reservedQty);
  }
  return { availableQty, hasActiveBatch: batches.length > 0 };
}
