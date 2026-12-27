"use client";

import Link from "next/link";
import { useState } from "react";
import type { PublicVariantDTO } from "@/lib/catalog";
import { addItemToGuestCart } from "@/lib/guest-cart";
import { formatPaiseToInr } from "@/lib/pricing";

interface ProductPurchaseActionsProps {
  productId: string;
  productName: string;
  productMrpPaise: number;
  productSalePricePaise: number | null;
  productLowestPrior30dPaise: number | null;
  productInStock: boolean;
  productExpiryDate: string | null;
  variants: PublicVariantDTO[];
}

/**
 * Displays variant selection, GST-inclusive pricing, 30-day lowest prior price,
 * expiry date, and real cart integration (guest localStorage merge + MongoDB cart).
 */
export function ProductPurchaseActions({
  productId,
  productName,
  productMrpPaise,
  productSalePricePaise,
  productLowestPrior30dPaise,
  productInStock,
  productExpiryDate,
  variants,
}: ProductPurchaseActionsProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>(variants[0]?.id ?? "");
  const [adding, setAdding] = useState(false);
  const [wishlisted, setWishlisted] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [cartNotice, setCartNotice] = useState<{
    message: string;
    tone: "success" | "info" | "error";
    showLoginLink?: boolean;
    showCartLink?: boolean;
  } | null>(null);

  const activeVariant = variants.find((v) => v.id === selectedVariantId);
  const mrpPaise = activeVariant ? activeVariant.mrpPaise : productMrpPaise;
  const salePricePaise = activeVariant ? activeVariant.salePricePaise : productSalePricePaise;
  const lowestPrior30dPaise = activeVariant
    ? activeVariant.lowestPrior30dPaise
    : productLowestPrior30dPaise;
  const inStock = activeVariant ? activeVariant.availableQty > 0 : productInStock;
  const expiryIso = activeVariant?.nearestExpiryDate ?? productExpiryDate;

  const isReduced = salePricePaise !== null && salePricePaise < mrpPaise;
  const effectivePrice = isReduced ? salePricePaise : mrpPaise;

  async function handleOptimisticWishlist() {
    const previous = wishlisted;
    setWishlisted(!previous);
    setFeedback(null);

    try {
      // Simulate server persistence check until Phase 3 user auth/wishlist endpoint exists.
      await new Promise<void>((resolve, reject) => {
        window.setTimeout(() => {
          if (typeof navigator !== "undefined" && !navigator.onLine) {
            reject(new Error("Offline"));
          } else {
            resolve();
          }
        }, 120);
      });
      setFeedback(!previous ? "Saved for this session." : "Removed from saved list.");
    } catch {
      // Roll back optimistically updated state on error.
      setWishlisted(previous);
      setFeedback("Could not update wishlist while offline. Reverted.");
    }
  }

  async function handleAddToCart() {
    if (!activeVariant) {
      setCartNotice({
        message: "Please select an available pack size.",
        tone: "info",
      });
      return;
    }

    setAdding(true);
    setCartNotice(null);

    try {
      const res = await fetch("/api/cart/items", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add",
          productId,
          variantId: activeVariant.id,
          qty: 1,
        }),
      });

      if (res.status === 401) {
        const result = addItemToGuestCart({
          productId,
          variantId: activeVariant.id,
          qty: 1,
          label: `${productName} (${activeVariant.label})`,
        });

        if (result.limitReached) {
          setCartNotice({
            message: "Guest cart is full (25 distinct items max). Sign in to manage your cart.",
            tone: "error",
            showLoginLink: true,
          });
          return;
        }

        setCartNotice({
          message: result.capped
            ? "Saved to your temporary cart (capped at 10 per item). Sign in to sync your cart and proceed to checkout."
            : "Saved to your temporary cart. Sign in to sync your cart and proceed to checkout.",
          tone: "info",
          showLoginLink: true,
        });
        return;
      }

      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setCartNotice({
          message: json?.error?.message ?? "Could not add this item to your cart.",
          tone: "error",
        });
        return;
      }

      setCartNotice({
        message: `Added ${productName} (${activeVariant.label}) to your cart.`,
        tone: "success",
        showCartLink: true,
      });
    } catch {
      setCartNotice({
        message: "Network error. Please try again.",
        tone: "error",
      });
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="text-3xl font-semibold text-stone-950">
            {formatPaiseToInr(effectivePrice)}
          </span>
          {isReduced && (
            <span className="text-lg text-stone-500 line-through">
              {formatPaiseToInr(mrpPaise)}
            </span>
          )}
          <span className="text-xs font-medium text-stone-500">(Incl. of all taxes / GST)</span>
        </div>
        {isReduced && lowestPrior30dPaise !== null && (
          <p className="mt-1.5 text-sm font-medium text-emerald-900">
            Lowest price in previous 30 days: {formatPaiseToInr(lowestPrior30dPaise)}
          </p>
        )}
      </div>

      {variants.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm font-medium text-stone-800">Pack Size / Variant</div>
          <div className="flex flex-wrap gap-2">
            {variants.map((variant) => {
              const selected = variant.id === selectedVariantId;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setSelectedVariantId(variant.id)}
                  className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition ${
                    selected
                      ? "border-emerald-700 bg-emerald-50 text-emerald-950"
                      : "border-stone-300 bg-white text-stone-700 hover:border-stone-400"
                  }`}
                >
                  {variant.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span
          className={`rounded-full px-3 py-1 font-medium ${
            inStock ? "bg-emerald-100 text-emerald-900" : "bg-stone-200 text-stone-700"
          }`}
        >
          {inStock ? "In stock" : "Currently out of stock"}
        </span>
        {expiryIso && (
          <span className="text-stone-600">
            Expiry / Best before:{" "}
            <strong className="font-medium text-stone-900">
              {new Date(expiryIso).toLocaleDateString("en-IN", {
                month: "short",
                year: "numeric",
              })}
            </strong>
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void handleAddToCart()}
          disabled={!inStock || adding || !activeVariant}
          className="flex-1 rounded-xl bg-emerald-800 px-6 py-3 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:bg-stone-300 sm:flex-none"
        >
          {!inStock
            ? "Out of Stock"
            : adding
              ? "Adding..."
              : "Add to Cart (Prepaid Only)"}
        </button>
        <button
          type="button"
          onClick={() => void handleOptimisticWishlist()}
          aria-pressed={wishlisted}
          className="rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-medium text-stone-800 transition hover:bg-stone-50"
        >
          {wishlisted ? "Saved" : "Save"}
        </button>
      </div>

      {feedback && <p className="text-xs text-stone-600">{feedback}</p>}
      {cartNotice && (
        <div
          role={cartNotice.tone === "error" ? "alert" : "status"}
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs ${
            cartNotice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : cartNotice.tone === "error"
                ? "border-red-200 bg-red-50 text-red-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <span>{cartNotice.message}</span>
          {cartNotice.showLoginLink && (
            <Link
              href="/login?next=/cart"
              className="font-semibold text-emerald-900 underline"
            >
              Sign in to continue
            </Link>
          )}
          {cartNotice.showCartLink && (
            <Link
              href="/cart"
              className="font-semibold text-emerald-900 underline"
            >
              View cart
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
