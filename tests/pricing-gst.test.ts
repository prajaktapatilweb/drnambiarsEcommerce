import { describe, expect, it } from "vitest";
import {
  calculateCartPricing,
  computeEffectivePricePaise,
  splitInclusiveGstPaise,
  type CouponCandidate,
  type PricingInputLine,
} from "@/lib/pricing";

function makeLine(overrides: Partial<PricingInputLine> = {}): PricingInputLine {
  return {
    productId: "prod_1",
    productSlug: "sample-oil",
    productName: "Sample Herbal Oil",
    sku: "OIL-100",
    variantId: "var_1",
    variantLabel: "100 ml",
    imagePath: null,
    imageAlt: "Sample",
    productStatus: "published",
    productIsActive: true,
    variantIsActive: true,
    hsnCode: "30049011",
    gstPercent: 12,
    mrpPaise: 50000, // ₹500.00
    salePricePaise: null,
    lowestPrior30dPaise: 45000,
    allowCouponOnSale: false,
    requestedQty: 1,
    availableStockQty: 10,
    nearestExpiryDate: "2028-01-01T00:00:00.000Z",
    hasActiveUnexpiredBatch: true,
    ...overrides,
  };
}

function makeCoupon(overrides: Partial<CouponCandidate> = {}): CouponCandidate {
  return {
    code: "SAVE10",
    type: "percent",
    value: 10,
    minOrderPaise: 10000,
    maxDiscountPaise: null,
    startsAt: new Date("2025-01-01T00:00:00.000Z"),
    endsAt: new Date("2030-01-01T00:00:00.000Z"),
    usageLimit: 100,
    usedCount: 0,
    perUserLimit: 5,
    userUsageCount: 0,
    isActive: true,
    ...overrides,
  };
}

describe("Pricing & GST (integer paise)", () => {
  it("computes effective price using sale price only when strictly lower than MRP", () => {
    expect(computeEffectivePricePaise(50000, 42000)).toBe(42000);
    expect(computeEffectivePricePaise(50000, 50000)).toBe(50000);
    expect(computeEffectivePricePaise(50000, 55000)).toBe(50000);
    expect(computeEffectivePricePaise(50000, null)).toBe(50000);
  });

  it("splits GST-inclusive intra-state amounts into CGST + SGST with exact invariant", () => {
    const split = splitInclusiveGstPaise({
      inclusiveAmountPaise: 11200, // ₹112.00 @ 12%
      gstPercent: 12,
      sellerState: "Kerala",
      buyerState: "Kerala",
    });

    expect(split.taxMode).toBe("intra_state");
    expect(split.taxablePaise).toBe(10000);
    expect(split.totalTaxPaise).toBe(1200);
    expect(split.cgstPaise).toBe(600);
    expect(split.sgstPaise).toBe(600);
    expect(split.igstPaise).toBe(0);
    expect(split.taxablePaise + split.cgstPaise + split.sgstPaise).toBe(11200);
  });

  it("splits odd-paise intra-state GST without losing a single paisa", () => {
    const split = splitInclusiveGstPaise({
      inclusiveAmountPaise: 49900,
      gstPercent: 18,
      sellerState: "Kerala",
      buyerState: "Kerala",
    });

    expect(split.taxMode).toBe("intra_state");
    expect(split.cgstPaise + split.sgstPaise).toBe(split.totalTaxPaise);
    expect(split.taxablePaise + split.cgstPaise + split.sgstPaise).toBe(49900);
    expect(Number.isInteger(split.taxablePaise)).toBe(true);
    expect(Number.isInteger(split.cgstPaise)).toBe(true);
    expect(Number.isInteger(split.sgstPaise)).toBe(true);
  });

  it("splits GST-inclusive inter-state amounts into IGST only", () => {
    const split = splitInclusiveGstPaise({
      inclusiveAmountPaise: 10500, // ₹105.00 @ 5%
      gstPercent: 5,
      sellerState: "Kerala",
      buyerState: "Maharashtra",
    });

    expect(split.taxMode).toBe("inter_state");
    expect(split.taxablePaise).toBe(10000);
    expect(split.totalTaxPaise).toBe(500);
    expect(split.cgstPaise).toBe(0);
    expect(split.sgstPaise).toBe(0);
    expect(split.igstPaise).toBe(500);
    expect(split.taxablePaise + split.igstPaise).toBe(10500);
  });

  it("blocks coupon stacking on sale items when allowCouponOnSale is false", () => {
    const result = calculateCartPricing({
      lines: [
        makeLine({
          mrpPaise: 50000,
          salePricePaise: 40000,
          allowCouponOnSale: false,
        }),
      ],
      coupon: makeCoupon({ code: "SAVE10", type: "percent", value: 10 }),
      requestedCouponCode: "SAVE10",
      deliveryRules: [],
      sellerState: "Kerala",
      buyerState: "Kerala",
    });

    expect(result.subtotalPaise).toBe(40000);
    expect(result.coupon.applied).toBe(false);
    expect(result.discountPaise).toBe(0);
    expect(result.grandTotalPaise).toBe(40000);
  });

  it("allows coupon stacking on sale items when allowCouponOnSale is true", () => {
    const result = calculateCartPricing({
      lines: [
        makeLine({
          mrpPaise: 50000,
          salePricePaise: 40000,
          allowCouponOnSale: true,
        }),
      ],
      coupon: makeCoupon({ code: "SAVE10", type: "percent", value: 10 }),
      requestedCouponCode: "SAVE10",
      deliveryRules: [],
      sellerState: "Kerala",
      buyerState: "Kerala",
    });

    expect(result.subtotalPaise).toBe(40000);
    expect(result.coupon.applied).toBe(true);
    expect(result.discountPaise).toBe(4000);
    expect(result.grandTotalPaise).toBe(36000);
  });

  it("rejects expired coupons cleanly", () => {
    const result = calculateCartPricing({
      lines: [makeLine({ mrpPaise: 50000, salePricePaise: null })],
      coupon: makeCoupon({
        code: "EXPIRED",
        endsAt: new Date("2025-01-01T00:00:00.000Z"),
      }),
      requestedCouponCode: "EXPIRED",
      deliveryRules: [],
      sellerState: "Kerala",
      buyerState: "Kerala",
      now: new Date("2026-06-01T00:00:00.000Z"),
    });

    expect(result.coupon.applied).toBe(false);
    expect(result.discountPaise).toBe(0);
  });

  it("preserves lowestPrior30dPaise for reduced-price lines", () => {
    const historyPricesInLast30d = [50000, 46000, 44000, 47500];
    const lowestPrior30dPaise = Math.min(...historyPricesInLast30d);

    const result = calculateCartPricing({
      lines: [
        makeLine({
          mrpPaise: 50000,
          salePricePaise: 42000,
          lowestPrior30dPaise,
        }),
      ],
      coupon: null,
      requestedCouponCode: null,
      deliveryRules: [],
      sellerState: "Kerala",
      buyerState: "Kerala",
    });

    expect(result.items[0]?.isOnSale).toBe(true);
    expect(result.items[0]?.lowestPrior30dPaise).toBe(44000);
  });
});
