import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { apiJson, handleRouteError } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { calculateCartPricingFromDb } from "@/lib/pricing-server";
import { requireAuth } from "@/lib/rbac";
import { cartCouponSchema } from "@/lib/validators/cart";
import { Cart } from "@/models";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await req.json();
    const parsed = cartCouponSchema.parse(rawBody);
    const normalizedCode = parsed.code && parsed.code.length > 0 ? parsed.code : null;

    await connectToDatabase();

    let cart = await Cart.findOne({ userId: auth.session.userId });
    if (!cart) {
      cart = new Cart({
        userId: new mongoose.Types.ObjectId(auth.session.userId),
        items: [],
        couponCode: null,
      });
    }

    const pricing = await calculateCartPricingFromDb({
      items: cart.items,
      couponCode: normalizedCode,
      userId: auth.session.userId,
    });

    // Persist coupon only if clearing or if it is currently valid & applied.
    if (normalizedCode === null) {
      cart.couponCode = null;
      await cart.save();
    } else if (pricing.coupon.applied) {
      cart.couponCode = pricing.coupon.code;
      await cart.save();
    }

    return apiJson({ pricing });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
