import type { Metadata } from "next";
import Link from "next/link";
import { CheckoutReviewClient } from "@/components/storefront/CheckoutReviewClient";
import { getCurrentSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Checkout Review | Dr. Nambiar's",
  description:
    "Confirm delivery address, itemized GST breakdown, and 18+ eligibility before prepaid checkout.",
};

export default async function CheckoutPage() {
  let isAuthenticated = false;
  try {
    const session = await getCurrentSession();
    isAuthenticated = Boolean(session);
  } catch {
    isAuthenticated = false;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-stone-950">
            Checkout Review
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Verify your delivery address, itemized GST totals, and policy disclosures.
          </p>
        </div>
        <Link href="/cart" className="text-sm font-medium text-emerald-800 hover:underline">
          ← Back to cart
        </Link>
      </div>

      {isAuthenticated ? (
        <CheckoutReviewClient />
      ) : (
        <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-8 shadow-xs">
          <h2 className="text-xl font-semibold text-stone-950">
            Sign in required for checkout
          </h2>
          <p className="text-sm text-stone-600">
            Please sign in with a verified account (18+ only) to select a delivery
            address and review your GST invoice summary.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/login?next=/checkout"
              className="rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
            >
              Sign in to continue
            </Link>
            <Link
              href="/cart"
              className="rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
            >
              Back to cart
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
