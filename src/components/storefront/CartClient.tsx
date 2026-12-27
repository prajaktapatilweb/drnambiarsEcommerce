"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  clearGuestCart,
  mergeGuestCartIntoAccount,
  readGuestCart,
  type GuestCartItem,
} from "@/lib/guest-cart";
import { formatPaiseToInr, type PricingResult } from "@/lib/pricing";

interface CartClientProps {
  isAuthenticated: boolean;
}

export function CartClient({ isAuthenticated }: CartClientProps) {
  const [pricing, setPricing] = useState<PricingResult | null>(null);
  const [guestItems, setGuestItems] = useState<GuestCartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [message, setMessage] = useState<{
    text: string;
    tone: "info" | "success" | "error";
  } | null>(null);
  const [mergeNotices, setMergeNotices] = useState<string[]>([]);

  const loadCart = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });
      if (res.status === 401) {
        setPricing(null);
        setGuestItems(readGuestCart());
        return;
      }
      if (!res.ok) {
        setMessage({
          text: "Unable to load your cart right now. Please try again.",
          tone: "error",
        });
        return;
      }
      const json = (await res.json()) as { pricing: PricingResult };
      setPricing(json.pricing);
      setCouponInput(json.pricing.coupon.code ?? "");
    } catch {
      setMessage({
        text: "Network error while loading cart.",
        tone: "error",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setGuestItems(readGuestCart());
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      const mergeRes = await mergeGuestCartIntoAccount();
      if (!cancelled && mergeRes.notices.length > 0) {
        setMergeNotices(mergeRes.notices);
      }
      if (!cancelled) {
        await loadCart();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, loadCart]);

  async function updateItemQty(
    productId: string,
    variantId: string,
    action: "set" | "remove",
    qty?: number
  ) {
    const key = `${productId}:${variantId}`;
    setBusyKey(key);
    setMessage(null);
    try {
      const res = await fetch("/api/cart/items", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          productId,
          variantId,
          ...(action === "set" ? { qty } : {}),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        pricing?: PricingResult;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.pricing) {
        setMessage({
          text: json?.error?.message ?? "Could not update cart item.",
          tone: "error",
        });
        return;
      }
      setPricing(json.pricing);
    } catch {
      setMessage({ text: "Network error while updating item.", tone: "error" });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleClearCart() {
    setBusyKey("clear");
    setMessage(null);
    try {
      const res = await fetch("/api/cart", { method: "DELETE" });
      if (!res.ok) {
        setMessage({ text: "Could not clear cart.", tone: "error" });
        return;
      }
      const json = (await res.json()) as { pricing: PricingResult };
      setPricing(json.pricing);
      setCouponInput("");
      setMessage({ text: "Your cart has been cleared.", tone: "info" });
    } catch {
      setMessage({ text: "Network error while clearing cart.", tone: "error" });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleApplyCoupon(e: FormEvent) {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    setBusyKey("coupon");
    setMessage(null);
    try {
      const res = await fetch("/api/cart/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.length > 0 ? code : null }),
      });
      const json = (await res.json().catch(() => null)) as {
        pricing?: PricingResult;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.pricing) {
        setMessage({
          text: json?.error?.message ?? "Could not apply coupon.",
          tone: "error",
        });
        return;
      }
      setPricing(json.pricing);
      if (json.pricing.coupon.message) {
        setMessage({
          text: json.pricing.coupon.message,
          tone: json.pricing.coupon.applied ? "success" : "error",
        });
      }
    } catch {
      setMessage({ text: "Network error while applying coupon.", tone: "error" });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemoveCoupon() {
    setBusyKey("coupon");
    setMessage(null);
    try {
      const res = await fetch("/api/cart/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: null }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as { pricing: PricingResult };
      setPricing(json.pricing);
      setCouponInput("");
      setMessage({ text: "Coupon removed.", tone: "info" });
    } finally {
      setBusyKey(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-8 text-sm text-stone-600">
        Loading your cart and live pricing...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="space-y-2">
          <h2 className="text-xl font-semibold text-stone-950">
            Sign in to view your cart &amp; checkout
          </h2>
          <p className="text-sm text-stone-600">
            Guests can browse freely, and adding items or proceeding to checkout
            requires a verified account (18+ only). Any items saved in this
            browser will automatically merge into your account cart on sign-in.
          </p>
        </div>

        {guestItems.length > 0 && (
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-emerald-950">
                Saved guest items ({guestItems.reduce((s, i) => s + i.qty, 0)})
              </h3>
              <button
                type="button"
                onClick={() => {
                  clearGuestCart();
                  setGuestItems([]);
                }}
                className="text-xs font-medium text-stone-600 hover:underline"
              >
                Clear saved items
              </button>
            </div>
            <ul className="divide-y divide-emerald-100 text-sm text-stone-800">
              {guestItems.map((item) => (
                <li
                  key={`${item.productId}:${item.variantId}`}
                  className="flex items-center justify-between py-2"
                >
                  <span>{item.label ?? `Item ${item.variantId.slice(-6)}`}</span>
                  <span className="font-medium">Qty: {item.qty}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-stone-600">
              Live prices, GST breakdown, and batch stock are validated on the
              server after you sign in.
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Link
            href="/login?next=/cart"
            className="rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            Sign in to continue
          </Link>
          <Link
            href="/register"
            className="rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
          >
            Create account
          </Link>
          <Link
            href="/catalog"
            className="rounded-xl px-4 py-2.5 text-sm font-medium text-emerald-800 hover:underline"
          >
            Browse catalog
          </Link>
        </div>
      </div>
    );
  }

  if (!pricing || pricing.items.length === 0) {
    return (
      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-8 text-center">
        <h2 className="text-xl font-semibold text-stone-900">Your cart is empty</h2>
        <p className="text-sm text-stone-600">
          Explore our published Ayurvedic formulations and herbal teas.
        </p>
        <div>
          <Link
            href="/catalog"
            className="inline-flex rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            Continue shopping
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {mergeNotices.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900"
        >
          <p className="font-semibold">Guest cart merge updates:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {mergeNotices.map((notice, idx) => (
              <li key={idx}>{notice}</li>
            ))}
          </ul>
        </div>
      )}

      {message && (
        <div
          role={message.tone === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm ${
            message.tone === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : message.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-stone-200 bg-stone-50 text-stone-800"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-stone-900">
              Cart Items ({pricing.itemCount})
            </h2>
            <button
              type="button"
              disabled={busyKey === "clear"}
              onClick={() => void handleClearCart()}
              className="text-xs font-medium text-stone-600 hover:text-red-700 hover:underline disabled:opacity-50"
            >
              Clear cart
            </button>
          </div>

          <ul className="space-y-4">
            {pricing.items.map((item) => {
              const key = `${item.productId}:${item.variantId}`;
              const isBusy = busyKey === key;

              return (
                <li
                  key={key}
                  className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <Link
                        href={`/products/${item.productSlug}`}
                        className="text-base font-semibold text-stone-950 hover:text-emerald-800"
                      >
                        {item.productName}
                      </Link>
                      <p className="text-xs text-stone-600">
                        Pack: <strong className="text-stone-800">{item.variantLabel}</strong>{" "}
                        · SKU: {item.sku} · HSN: {item.hsnCode || "[Pending]"} · GST:{" "}
                        {item.gstPercent}% (incl.)
                      </p>

                      <div className="flex flex-wrap items-baseline gap-2 pt-1">
                        <span className="text-sm font-semibold text-stone-900">
                          {formatPaiseToInr(item.unitEffectivePricePaise)}
                        </span>
                        {item.isOnSale && (
                          <span className="text-xs text-stone-500 line-through">
                            {formatPaiseToInr(item.unitMrpPaise)}
                          </span>
                        )}
                        {item.isOnSale && item.lowestPrior30dPaise !== null && (
                          <span className="text-xs font-medium text-emerald-900">
                            Lowest in 30d: {formatPaiseToInr(item.lowestPrior30dPaise)}
                          </span>
                        )}
                      </div>

                      {item.isOnSale && !item.allowCouponOnSale && (
                        <p className="text-xs text-stone-500">
                          Coupon discounts do not apply to this sale item.
                        </p>
                      )}

                      {item.issues.length > 0 && (
                        <p className="text-xs font-medium text-red-700">
                          {item.issues.join(" ")}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                      <div className="text-right">
                        <div className="text-base font-semibold text-stone-950">
                          {formatPaiseToInr(item.lineTotalPaise)}
                        </div>
                        {item.lineCouponDiscountPaise > 0 && (
                          <div className="text-xs text-emerald-800">
                            Coupon −{formatPaiseToInr(item.lineCouponDiscountPaise)}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy || item.qty <= 1}
                          onClick={() =>
                            void updateItemQty(
                              item.productId,
                              item.variantId,
                              "set",
                              item.qty - 1
                            )
                          }
                          aria-label={`Decrease quantity of ${item.productName}`}
                          className="h-8 w-8 rounded-lg border border-stone-300 text-sm font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-40"
                        >
                          −
                        </button>
                        <span className="w-6 text-center text-sm font-medium">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          disabled={
                            isBusy ||
                            item.qty >= 10 ||
                            item.qty >= item.availableStockQty
                          }
                          onClick={() =>
                            void updateItemQty(
                              item.productId,
                              item.variantId,
                              "set",
                              item.qty + 1
                            )
                          }
                          aria-label={`Increase quantity of ${item.productName}`}
                          className="h-8 w-8 rounded-lg border border-stone-300 text-sm font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-40"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void updateItemQty(item.productId, item.variantId, "remove")
                          }
                          className="ml-2 text-xs font-medium text-red-700 hover:underline disabled:opacity-40"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <aside className="space-y-5">
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold text-stone-900">Coupon Code</h2>
            <form onSubmit={handleApplyCoupon} className="mt-3 flex gap-2">
              <label htmlFor="coupon-code" className="sr-only">
                Coupon code
              </label>
              <input
                id="coupon-code"
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Enter code"
                className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase focus:border-emerald-700 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busyKey === "coupon"}
                className="rounded-lg border border-emerald-800 px-4 py-2 text-sm font-medium text-emerald-900 hover:bg-emerald-50 disabled:opacity-50"
              >
                Apply
              </button>
            </form>
            {pricing.coupon.applied && (
              <div className="mt-2 flex items-center justify-between text-xs text-emerald-900">
                <span>
                  Applied: <strong>{pricing.coupon.code}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemoveCoupon()}
                  className="font-medium underline"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold text-stone-900">Order Summary</h2>
            <dl className="space-y-2 text-sm text-stone-700">
              <div className="flex justify-between">
                <dt>Total MRP</dt>
                <dd>{formatPaiseToInr(pricing.mrpTotalPaise)}</dd>
              </div>
              {pricing.saleSavingsPaise > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <dt>Sale savings</dt>
                  <dd>−{formatPaiseToInr(pricing.saleSavingsPaise)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt>Subtotal (GST incl.)</dt>
                <dd>{formatPaiseToInr(pricing.subtotalPaise)}</dd>
              </div>
              {pricing.discountPaise > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <dt>Coupon discount</dt>
                  <dd>−{formatPaiseToInr(pricing.discountPaise)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt>Delivery charge</dt>
                <dd>
                  {pricing.deliveryFeePaise === 0
                    ? "Free"
                    : formatPaiseToInr(pricing.deliveryFeePaise)}
                </dd>
              </div>
              <div className="border-t border-stone-200 pt-2 text-xs text-stone-600">
                <div className="flex justify-between">
                  <dt>Taxable value</dt>
                  <dd>{formatPaiseToInr(pricing.taxableTotalPaise)}</dd>
                </div>
                {pricing.taxMode === "intra_state" ? (
                  <>
                    <div className="flex justify-between">
                      <dt>CGST (incl.)</dt>
                      <dd>{formatPaiseToInr(pricing.cgstTotalPaise)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>SGST (incl.)</dt>
                      <dd>{formatPaiseToInr(pricing.sgstTotalPaise)}</dd>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between">
                    <dt>
                      {pricing.taxMode === "inter_state"
                        ? "IGST (incl.)"
                        : "Total GST (incl.)"}
                    </dt>
                    <dd>{formatPaiseToInr(pricing.totalTaxPaise)}</dd>
                  </div>
                )}
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-3 text-base font-semibold text-stone-950">
                <dt>Grand Total</dt>
                <dd>{formatPaiseToInr(pricing.grandTotalPaise)}</dd>
              </div>
            </dl>

            <Link
              href="/checkout"
              className="mt-4 block w-full rounded-xl bg-emerald-800 px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-emerald-900"
            >
              Proceed to Checkout Review
            </Link>
            <p className="text-center text-xs text-stone-500">
              Prepaid only via Razorpay · No Cash on Delivery
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
