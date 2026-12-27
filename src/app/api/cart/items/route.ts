import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { apiError, apiJson, handleRouteError } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import {
  calculateCartPricingFromDb,
  getLiveVariantAvailableStock,
} from "@/lib/pricing-server";
import { requireAuth } from "@/lib/rbac";
import { cartUpdateItemSchema } from "@/lib/validators/cart";
import {
  Cart,
  MAX_CART_ITEMS,
  MAX_CART_LINE_QTY,
  Product,
  Variant,
} from "@/models";

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await req.json();
    const input = cartUpdateItemSchema.parse(rawBody);

    await connectToDatabase();

    let cart = await Cart.findOne({ userId: auth.session.userId });
    if (!cart) {
      cart = new Cart({
        userId: new mongoose.Types.ObjectId(auth.session.userId),
        items: [],
        couponCode: null,
      });
    }

    const existingIdx = cart.items.findIndex(
      (item) =>
        item.productId.toString() === input.productId &&
        item.variantId.toString() === input.variantId
    );

    if (input.action === "remove" || (input.action === "set" && input.qty === 0)) {
      if (existingIdx >= 0) {
        cart.items.splice(existingIdx, 1);
      }
      await cart.save();
      const pricing = await calculateCartPricingFromDb({
        items: cart.items,
        couponCode: cart.couponCode,
        userId: auth.session.userId,
      });
      return apiJson({ pricing });
    }

    // Validate published product, active variant, and live unexpired MongoDB batch stock.
    const [product, variant, stockInfo] = await Promise.all([
      Product.findById(input.productId).select({ status: 1, isActive: 1 }).lean(),
      Variant.findById(input.variantId).select({ productId: 1, isActive: 1 }).lean(),
      getLiveVariantAvailableStock(input.variantId),
    ]);

    if (!product || !product.isActive || product.status !== "published") {
      return apiError(
        "BUSINESS_RULE_ERROR",
        "This product is not currently available for purchase.",
        422,
        auth.requestId
      );
    }

    if (!variant || !variant.isActive || variant.productId.toString() !== input.productId) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        "The selected product variant is not available.",
        422,
        auth.requestId
      );
    }

    if (!stockInfo.hasActiveBatch || stockInfo.availableQty <= 0) {
      return apiError(
        "CONFLICT",
        "This item is currently out of stock or has no unexpired batch available.",
        409,
        auth.requestId
      );
    }

    const requestedQty = input.qty ?? 1;
    const currentQty = existingIdx >= 0 ? cart.items[existingIdx]!.qty : 0;
    const desiredQty = input.action === "add" ? currentQty + requestedQty : requestedQty;

    if (existingIdx < 0 && cart.items.length >= MAX_CART_ITEMS) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        `Your cart cannot contain more than ${MAX_CART_ITEMS} distinct items.`,
        422,
        auth.requestId
      );
    }

    if (desiredQty > MAX_CART_LINE_QTY) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        `Maximum ${MAX_CART_LINE_QTY} units allowed per item.`,
        422,
        auth.requestId
      );
    }

    if (desiredQty > stockInfo.availableQty) {
      return apiError(
        "CONFLICT",
        `Only ${stockInfo.availableQty} unit(s) currently available in stock.`,
        409,
        auth.requestId
      );
    }

    if (existingIdx >= 0) {
      cart.items[existingIdx]!.qty = desiredQty;
    } else {
      cart.items.push({
        productId: new mongoose.Types.ObjectId(input.productId),
        variantId: new mongoose.Types.ObjectId(input.variantId),
        qty: desiredQty,
      });
    }

    await cart.save();

    const pricing = await calculateCartPricingFromDb({
      items: cart.items,
      couponCode: cart.couponCode,
      userId: auth.session.userId,
    });

    return apiJson({ pricing });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
