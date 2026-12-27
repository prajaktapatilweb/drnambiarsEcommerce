import { normalizeStateName } from "./indian-states";

/**
 * Formats integer paise to INR string for display only.
 * All server arithmetic stays strictly in integer paise.
 */
export function formatPaiseToInr(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.trunc(paise) : 0;
  const rupees = Math.floor(Math.abs(safe) / 100);
  const remainder = Math.abs(safe) % 100;
  const sign = safe < 0 ? "-" : "";
  return `${sign}₹${rupees.toLocaleString("en-IN")}.${String(remainder).padStart(2, "0")}`;
}

export function computeEffectivePricePaise(
  mrpPaise: number,
  salePricePaise?: number | null
): number {
  if (
    typeof salePricePaise === "number" &&
    Number.isInteger(salePricePaise) &&
    salePricePaise > 0 &&
    salePricePaise < mrpPaise
  ) {
    return salePricePaise;
  }
  return mrpPaise;
}

export type TaxMode = "intra_state" | "inter_state" | "unconfigured";

export interface GstSplitPaise {
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  taxMode: TaxMode;
}

/**
 * Pure integer-paise GST-inclusive tax extraction.
 * Guarantees taxablePaise + cgstPaise + sgstPaise + igstPaise === inclusiveAmountPaise.
 */
export function splitInclusiveGstPaise(params: {
  inclusiveAmountPaise: number;
  gstPercent: number;
  sellerState: string | null;
  buyerState: string | null;
}): GstSplitPaise {
  const amount = Math.max(0, Math.trunc(params.inclusiveAmountPaise));
  const gstPercent = Math.max(0, Math.min(28, params.gstPercent));

  const sellerNorm = params.sellerState ? normalizeStateName(params.sellerState) : "";
  const buyerNorm = params.buyerState ? normalizeStateName(params.buyerState) : "";

  let taxMode: TaxMode = "unconfigured";
  if (sellerNorm && buyerNorm) {
    taxMode = sellerNorm === buyerNorm ? "intra_state" : "inter_state";
  }

  if (amount === 0 || gstPercent === 0) {
    return {
      taxablePaise: amount,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      totalTaxPaise: 0,
      taxMode,
    };
  }

  // Scale percentage to basis points (integer) to avoid floating-point drift.
  const gstBps = Math.trunc(gstPercent * 100);
  const denom = 10000 + gstBps;
  const taxablePaise = Math.floor((amount * 10000 + Math.floor(denom / 2)) / denom);
  const totalTaxPaise = amount - taxablePaise;

  if (taxMode === "intra_state") {
    const cgstPaise = Math.floor(totalTaxPaise / 2);
    const sgstPaise = totalTaxPaise - cgstPaise;
    return {
      taxablePaise,
      cgstPaise,
      sgstPaise,
      igstPaise: 0,
      totalTaxPaise,
      taxMode,
    };
  }

  return {
    taxablePaise,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: totalTaxPaise,
    totalTaxPaise,
    taxMode,
  };
}

export interface PricingInputLine {
  productId: string;
  productSlug: string;
  productName: string;
  sku: string;
  variantId: string;
  variantLabel: string;
  imagePath: string | null;
  imageAlt: string;
  productStatus: "draft" | "approved" | "published";
  productIsActive: boolean;
  variantIsActive: boolean;
  hsnCode: string;
  gstPercent: number;
  mrpPaise: number;
  salePricePaise: number | null;
  lowestPrior30dPaise: number | null;
  allowCouponOnSale: boolean;
  requestedQty: number;
  availableStockQty: number;
  nearestExpiryDate: string | null;
  hasActiveUnexpiredBatch: boolean;
}

export interface CouponCandidate {
  code: string;
  type: "flat_paise" | "percent";
  value: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  startsAt: Date;
  endsAt: Date;
  usageLimit: number | null;
  usedCount: number;
  perUserLimit: number;
  userUsageCount: number;
  isActive: boolean;
}

export interface DeliveryChargeRuleCandidate {
  zone: string;
  state: string | null;
  pincodePrefix: string | null;
  feePaise: number;
  freeAbovePaise: number | null;
  isActive: boolean;
}

export interface PricedLineItem {
  productId: string;
  productSlug: string;
  productName: string;
  sku: string;
  variantId: string;
  variantLabel: string;
  imagePath: string | null;
  imageAlt: string;
  hsnCode: string;
  gstPercent: number;
  unitMrpPaise: number;
  unitSalePricePaise: number | null;
  unitEffectivePricePaise: number;
  lowestPrior30dPaise: number | null;
  isOnSale: boolean;
  allowCouponOnSale: boolean;
  qty: number;
  availableStockQty: number;
  nearestExpiryDate: string | null;
  lineMrpTotalPaise: number;
  lineSubtotalPaise: number;
  lineCouponDiscountPaise: number;
  lineTotalPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  issues: string[];
  isValidForCheckout: boolean;
}

export interface AppliedCouponResult {
  code: string | null;
  applied: boolean;
  discountPaise: number;
  message: string | null;
  eligibleSubtotalPaise: number;
}

export interface PricingResult {
  currency: "INR";
  items: PricedLineItem[];
  taxMode: TaxMode;
  sellerState: string | null;
  buyerState: string | null;
  sellerStateConfigured: boolean;
  itemCount: number;
  mrpTotalPaise: number;
  saleSavingsPaise: number;
  subtotalPaise: number;
  discountPaise: number;
  deliveryFeePaise: number;
  deliveryRuleZone: string | null;
  deliveryFreeAbovePaise: number | null;
  taxableTotalPaise: number;
  cgstTotalPaise: number;
  sgstTotalPaise: number;
  igstTotalPaise: number;
  totalTaxPaise: number;
  grandTotalPaise: number;
  coupon: AppliedCouponResult;
  blockingIssues: string[];
  isCheckoutEligible: boolean;
}

/**
 * Selects the best matching active delivery charge rule.
 * Priority: longest pincodePrefix match > exact state match > global fallback.
 */
export function selectDeliveryFeePaise(params: {
  rules: DeliveryChargeRuleCandidate[];
  discountedSubtotalPaise: number;
  buyerState: string | null;
  buyerPincode: string | null;
}): {
  feePaise: number;
  zone: string | null;
  freeAbovePaise: number | null;
} {
  if (params.discountedSubtotalPaise <= 0) {
    return { feePaise: 0, zone: null, freeAbovePaise: null };
  }

  const activeRules = params.rules.filter((r) => r.isActive);
  if (activeRules.length === 0) {
    return { feePaise: 0, zone: null, freeAbovePaise: null };
  }

  const pincode = params.buyerPincode?.trim() ?? "";
  const buyerStateNorm = params.buyerState ? normalizeStateName(params.buyerState) : "";

  let matched: DeliveryChargeRuleCandidate | null = null;

  if (pincode.length >= 2) {
    const prefixMatches = activeRules
      .filter((r) => r.pincodePrefix && pincode.startsWith(r.pincodePrefix.trim()))
      .sort((a, b) => (b.pincodePrefix?.length ?? 0) - (a.pincodePrefix?.length ?? 0));
    if (prefixMatches[0]) {
      matched = prefixMatches[0];
    }
  }

  if (!matched && buyerStateNorm) {
    const stateMatch = activeRules.find(
      (r) =>
        !r.pincodePrefix &&
        r.state !== null &&
        normalizeStateName(r.state) === buyerStateNorm
    );
    if (stateMatch) {
      matched = stateMatch;
    }
  }

  if (!matched) {
    matched = activeRules.find((r) => !r.pincodePrefix && !r.state) ?? null;
  }

  if (!matched) {
    return { feePaise: 0, zone: null, freeAbovePaise: null };
  }

  const feePaise =
    matched.freeAbovePaise !== null &&
    params.discountedSubtotalPaise >= matched.freeAbovePaise
      ? 0
      : Math.max(0, Math.trunc(matched.feePaise));

  return {
    feePaise,
    zone: matched.zone,
    freeAbovePaise: matched.freeAbovePaise,
  };
}

function evaluateCoupon(params: {
  coupon: CouponCandidate | null;
  requestedCode: string | null;
  subtotalPaise: number;
  eligibleSubtotalPaise: number;
  now: Date;
}): AppliedCouponResult {
  if (!params.requestedCode) {
    return {
      code: null,
      applied: false,
      discountPaise: 0,
      message: null,
      eligibleSubtotalPaise: params.eligibleSubtotalPaise,
    };
  }

  const normalizedCode = params.requestedCode.trim().toUpperCase();
  const coupon = params.coupon;

  if (!coupon || !coupon.isActive) {
    return {
      code: normalizedCode,
      applied: false,
      discountPaise: 0,
      message: "Coupon code is invalid or inactive.",
      eligibleSubtotalPaise: params.eligibleSubtotalPaise,
    };
  }

  if (params.now.getTime() < coupon.startsAt.getTime()) {
    return {
      code: normalizedCode,
      applied: false,
      discountPaise: 0,
      message: "This coupon is not active yet.",
      eligibleSubtotalPaise: params.eligibleSubtotalPaise,
    };
  }

  if (params.now.getTime() > coupon.endsAt.getTime()) {
    return {
      code: normalizedCode,
      applied: false,
      discountPaise: 0,
      message: "This coupon has expired.",
      eligibleSubtotalPaise: params.eligibleSubtotalPaise,
    };
  }

  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return {
      code: normalizedCode,
      applied: false,
      discountPaise: 0,
      message: "This coupon has reached its maximum usage limit.",
      eligibleSubtotalPaise: params.eligibleSubtotalPaise,
    };
  }

  if (coupon.userUsageCount >= coupon.perUserLimit) {
    return {
      code: normalizedCode,
      applied: false,
      discountPaise: 0,
      message: "You have already used this coupon the maximum number of times.",
      eligibleSubtotalPaise: params.eligibleSubtotalPaise,
    };
  }

  if (params.subtotalPaise < coupon.minOrderPaise) {
    return {
      code: normalizedCode,
      applied: false,
      discountPaise: 0,
      message: `Minimum order value of ${formatPaiseToInr(coupon.minOrderPaise)} required for this coupon.`,
      eligibleSubtotalPaise: params.eligibleSubtotalPaise,
    };
  }

  if (params.eligibleSubtotalPaise <= 0) {
    return {
      code: normalizedCode,
      applied: false,
      discountPaise: 0,
      message:
        "No items in your cart are eligible for this coupon (sale items may exclude coupons).",
      eligibleSubtotalPaise: 0,
    };
  }

  let discountPaise =
    coupon.type === "flat_paise"
      ? Math.trunc(coupon.value)
      : Math.floor((params.eligibleSubtotalPaise * Math.trunc(coupon.value)) / 100);

  if (coupon.maxDiscountPaise !== null) {
    discountPaise = Math.min(discountPaise, Math.trunc(coupon.maxDiscountPaise));
  }

  discountPaise = Math.max(0, Math.min(discountPaise, params.eligibleSubtotalPaise));

  return {
    code: coupon.code,
    applied: discountPaise > 0,
    discountPaise,
    message:
      discountPaise > 0
        ? `Coupon ${coupon.code} applied.`
        : "Coupon did not reduce the eligible subtotal.",
    eligibleSubtotalPaise: params.eligibleSubtotalPaise,
  };
}

/**
 * Pure integer-paise pricing & GST engine.
 * Validates published status, active unexpired batch stock, MRP vs sale price,
 * coupon eligibility (respecting allowCouponOnSale), delivery charge, and GST split.
 */
export function calculateCartPricing(params: {
  lines: PricingInputLine[];
  coupon: CouponCandidate | null;
  requestedCouponCode: string | null;
  deliveryRules: DeliveryChargeRuleCandidate[];
  sellerState: string | null;
  buyerState: string | null;
  buyerPincode?: string | null;
  now?: Date;
}): PricingResult {
  const now = params.now ?? new Date();
  const sellerState = params.sellerState?.trim() || null;
  const buyerState = params.buyerState?.trim() || null;
  const sellerStateConfigured = Boolean(sellerState);

  const blockingIssues: string[] = [];

  const preliminaryLines = params.lines.map((line) => {
    const issues: string[] = [];
    const qty = Math.max(0, Math.trunc(line.requestedQty));

    if (line.productStatus !== "published" || !line.productIsActive) {
      issues.push("Product is no longer available for purchase.");
    }
    if (!line.variantIsActive) {
      issues.push("Selected pack size is no longer active.");
    }
    if (!line.hasActiveUnexpiredBatch) {
      issues.push("No active unexpired batch available for this item.");
    }
    if (qty <= 0) {
      issues.push("Quantity must be at least 1.");
    } else if (line.availableStockQty < qty) {
      issues.push(
        line.availableStockQty > 0
          ? `Only ${line.availableStockQty} unit(s) currently in stock.`
          : "Out of stock."
      );
    }

    const unitMrpPaise = Math.max(0, Math.trunc(line.mrpPaise));
    const unitEffectivePricePaise = computeEffectivePricePaise(
      unitMrpPaise,
      line.salePricePaise
    );
    const isOnSale = unitEffectivePricePaise < unitMrpPaise;
    const lineMrpTotalPaise = unitMrpPaise * qty;
    const lineSubtotalPaise = unitEffectivePricePaise * qty;
    const isCouponEligible = !isOnSale || line.allowCouponOnSale;

    if (issues.length > 0) {
      blockingIssues.push(`${line.productName} (${line.variantLabel}): ${issues[0]}`);
    }

    return {
      line,
      qty,
      unitMrpPaise,
      unitEffectivePricePaise,
      isOnSale,
      lineMrpTotalPaise,
      lineSubtotalPaise,
      isCouponEligible,
      issues,
    };
  });

  const mrpTotalPaise = preliminaryLines.reduce((s, l) => s + l.lineMrpTotalPaise, 0);
  const subtotalPaise = preliminaryLines.reduce((s, l) => s + l.lineSubtotalPaise, 0);
  const saleSavingsPaise = Math.max(0, mrpTotalPaise - subtotalPaise);

  const eligibleSubtotalPaise = preliminaryLines
    .filter((l) => l.isCouponEligible && l.issues.length === 0)
    .reduce((s, l) => s + l.lineSubtotalPaise, 0);

  const couponResult = evaluateCoupon({
    coupon: params.coupon,
    requestedCode: params.requestedCouponCode,
    subtotalPaise,
    eligibleSubtotalPaise,
    now,
  });

  // Allocate coupon discount proportionally across eligible lines using integer paise.
  const lineDiscounts = new Array<number>(preliminaryLines.length).fill(0);
  if (couponResult.applied && couponResult.discountPaise > 0 && eligibleSubtotalPaise > 0) {
    const eligibleIndices = preliminaryLines
      .map((l, idx) => (l.isCouponEligible && l.issues.length === 0 ? idx : -1))
      .filter((idx) => idx >= 0);

    let allocated = 0;
    for (let i = 0; i < eligibleIndices.length; i++) {
      const idx = eligibleIndices[i]!;
      const lineSub = preliminaryLines[idx]!.lineSubtotalPaise;
      if (i === eligibleIndices.length - 1) {
        lineDiscounts[idx] = Math.min(
          lineSub,
          Math.max(0, couponResult.discountPaise - allocated)
        );
      } else {
        const share = Math.floor((lineSub * couponResult.discountPaise) / eligibleSubtotalPaise);
        const clamped = Math.min(lineSub, share);
        lineDiscounts[idx] = clamped;
        allocated += clamped;
      }
    }
  }

  let taxableTotalPaise = 0;
  let cgstTotalPaise = 0;
  let sgstTotalPaise = 0;
  let igstTotalPaise = 0;
  let totalTaxPaise = 0;
  let taxMode: TaxMode = "unconfigured";

  const pricedItems: PricedLineItem[] = preliminaryLines.map((entry, idx) => {
    const discount = lineDiscounts[idx] ?? 0;
    const lineTotalPaise = Math.max(0, entry.lineSubtotalPaise - discount);
    const gst = splitInclusiveGstPaise({
      inclusiveAmountPaise: lineTotalPaise,
      gstPercent: entry.line.gstPercent,
      sellerState,
      buyerState,
    });
    taxMode = gst.taxMode;

    taxableTotalPaise += gst.taxablePaise;
    cgstTotalPaise += gst.cgstPaise;
    sgstTotalPaise += gst.sgstPaise;
    igstTotalPaise += gst.igstPaise;
    totalTaxPaise += gst.totalTaxPaise;

    return {
      productId: entry.line.productId,
      productSlug: entry.line.productSlug,
      productName: entry.line.productName,
      sku: entry.line.sku,
      variantId: entry.line.variantId,
      variantLabel: entry.line.variantLabel,
      imagePath: entry.line.imagePath,
      imageAlt: entry.line.imageAlt,
      hsnCode: entry.line.hsnCode,
      gstPercent: entry.line.gstPercent,
      unitMrpPaise: entry.unitMrpPaise,
      unitSalePricePaise: entry.isOnSale ? entry.unitEffectivePricePaise : null,
      unitEffectivePricePaise: entry.unitEffectivePricePaise,
      lowestPrior30dPaise: entry.line.lowestPrior30dPaise,
      isOnSale: entry.isOnSale,
      allowCouponOnSale: entry.line.allowCouponOnSale,
      qty: entry.qty,
      availableStockQty: entry.line.availableStockQty,
      nearestExpiryDate: entry.line.nearestExpiryDate,
      lineMrpTotalPaise: entry.lineMrpTotalPaise,
      lineSubtotalPaise: entry.lineSubtotalPaise,
      lineCouponDiscountPaise: discount,
      lineTotalPaise,
      taxablePaise: gst.taxablePaise,
      cgstPaise: gst.cgstPaise,
      sgstPaise: gst.sgstPaise,
      igstPaise: gst.igstPaise,
      totalTaxPaise: gst.totalTaxPaise,
      issues: entry.issues,
      isValidForCheckout: entry.issues.length === 0,
    };
  });

  if (pricedItems.length > 0 && sellerState && buyerState) {
    taxMode =
      normalizeStateName(sellerState) === normalizeStateName(buyerState)
        ? "intra_state"
        : "inter_state";
  }

  const discountedSubtotalPaise = Math.max(0, subtotalPaise - couponResult.discountPaise);
  const delivery = selectDeliveryFeePaise({
    rules: params.deliveryRules,
    discountedSubtotalPaise,
    buyerState,
    buyerPincode: params.buyerPincode ?? null,
  });

  const grandTotalPaise = discountedSubtotalPaise + delivery.feePaise;
  const itemCount = pricedItems.reduce((sum, item) => sum + item.qty, 0);

  if (pricedItems.length === 0) {
    blockingIssues.push("Your cart is empty.");
  }

  return {
    currency: "INR",
    items: pricedItems,
    taxMode,
    sellerState,
    buyerState,
    sellerStateConfigured,
    itemCount,
    mrpTotalPaise,
    saleSavingsPaise,
    subtotalPaise,
    discountPaise: couponResult.discountPaise,
    deliveryFeePaise: delivery.feePaise,
    deliveryRuleZone: delivery.zone,
    deliveryFreeAbovePaise: delivery.freeAbovePaise,
    taxableTotalPaise,
    cgstTotalPaise,
    sgstTotalPaise,
    igstTotalPaise,
    totalTaxPaise,
    grandTotalPaise,
    coupon: couponResult,
    blockingIssues,
    isCheckoutEligible: pricedItems.length > 0 && blockingIssues.length === 0,
  };
}
