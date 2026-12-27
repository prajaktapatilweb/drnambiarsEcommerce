import type { Metadata } from "next";
import { CartClient } from "@/components/storefront/CartClient";
import { getCurrentSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shopping Cart | Dr. Nambiar's",
  description:
    "Review your cart items, coupon savings, delivery charge, and GST-inclusive breakdown.",
};

export default async function CartPage() {
  let isAuthenticated = false;
  try {
    const session = await getCurrentSession();
    isAuthenticated = Boolean(session);
  } catch {
    isAuthenticated = false;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-stone-950">
          Shopping Cart
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          All prices are calculated on the server in INR and include applicable GST.
        </p>
      </div>

      <CartClient isAuthenticated={isAuthenticated} />
    </div>
  );
}
