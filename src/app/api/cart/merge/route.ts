import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { apiJson, handleRouteError } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { calculateCartPricingFromDb } from "@/lib/pricing-server";
import { requireAuth } from "@/lib/rbac";
import { cartMergeSchema } from "@/lib/validators/cart";
import {
  Batch,
  Cart,
  MAX_CART_ITEMS,
  MAX_CART_LINE_QTY,
  Product,
  Variant,
} from "@/models";

/**
 * Merges a guest localStorage cart into the logged-in user's MongoDB cart.
 * Explicit merge rules:
 *  - Deduplicate guest lines by (productId, variantId), summing quantities.
 *  - Only published & active products with active variants and unexpired batch stock are merged.
 *  - Quantities are capped at min(MAX_CART_LINE_QTY, liveAvailableStock).
 *  - Total distinct cart lines are capped at MAX_CART_ITEMS.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await req.json();
    const parsed = cartMergeSchema.parse(rawBody);

    await connectToDatabase();

    let cart = await Cart.findOne({ userId: auth.session.userId });
    if (!cart) {
      cart = new Cart({
        userId: new mongoose.Types.ObjectId(auth.session.userId),
        items: [],
        couponCode: null,
      });
    }

    if (parsed.items.length === 0) {
      const pricing = await calculateCartPricingFromDb({
        items: cart.items,
        couponCode: cart.couponCode,
        userId: auth.session.userId,
      });
      return apiJson({ pricing, mergedCount: 0, notices: [] });
    }

    // Deduplicate incoming guest items by productId:variantId
    const incomingMap = new Map<string, { productId: string; variantId: string; qty: number }>();
    for (const item of parsed.items) {
      const key = `${item.productId}:${item.variantId}`;
      const existing = incomingMap.get(key);
      if (existing) {
        existing.qty = Math.min(MAX_CART_LINE_QTY, existing.qty + item.qty);
      } else {
        incomingMap.set(key, { ...item });
      }
    }

    const incomingItems = Array.from(incomingMap.values());
    const productIds = Array.from(
      new Set(incomingItems.map((i) => i.productId))
    ).map((id) => new mongoose.Types.ObjectId(id));
    const variantIds = Array.from(
      new Set(incomingItems.map((i) => i.variantId))
    ).map((id) => new mongoose.Types.ObjectId(id));

    const now = new Date();
    const [products, variants, batches] = await Promise.all([
      Product.find({
        _id: { $in: productIds },
        status: "published",
        isActive: true,
      })
        .select({ name: 1 })
        .lean(),
      Variant.find({
        _id: { $in: variantIds },
        isActive: true,
      })
        .select({ productId: 1, label: 1 })
        .lean(),
      Batch.find({
        variantId: { $in: variantIds },
        isActive: true,
        expiryDate: { $gt: now },
      })
        .select({ variantId: 1, stockQty: 1, reservedQty: 1 })
        .lean(),
    ]);

    const productById = new Map(products.map((p) => [p._id.toString(), p]));
    const variantById = new Map(variants.map((v) => [v._id.toString(), v]));
    const stockByVariant = new Map<string, number>();
    for (const b of batches) {
      const vid = b.variantId.toString();
      const avail = Math.max(0, b.stockQty - b.reservedQty);
      stockByVariant.set(vid, (stockByVariant.get(vid) ?? 0) + avail);
    }

    const notices: string[] = [];
    let mergedCount = 0;

    for (const incoming of incomingItems) {
      const product = productById.get(incoming.productId);
      const variant = variantById.get(incoming.variantId);
      if (!product || !variant || variant.productId.toString() !== incoming.productId) {
        notices.push("An unavailable item from your guest cart was skipped.");
        continue;
      }

      const availableStock = stockByVariant.get(incoming.variantId) ?? 0;
      if (availableStock <= 0) {
        notices.push(`${product.name} (${variant.label}) is out of stock and was skipped.`);
        continue;
      }

      const maxAllowed = Math.min(MAX_CART_LINE_QTY, availableStock);
      const existingIdx = cart.items.findIndex(
        (c) =>
          c.productId.toString() === incoming.productId &&
          c.variantId.toString() === incoming.variantId
      );

      if (existingIdx >= 0) {
        const combined = cart.items[existingIdx]!.qty + incoming.qty;
        const capped = Math.min(maxAllowed, combined);
        if (capped < combined) {
          notices.push(
            `${product.name} (${variant.label}) quantity capped at ${capped} due to stock/order limit.`
          );
        }
        cart.items[existingIdx]!.qty = capped;
        mergedCount += 1;
      } else {
        if (cart.items.length >= MAX_CART_ITEMS) {
          notices.push(`Cart limit of ${MAX_CART_ITEMS} distinct items reached; extra items skipped.`);
          break;
        }
        const capped = Math.min(maxAllowed, incoming.qty);
        if (capped < incoming.qty) {
          notices.push(
            `${product.name} (${variant.label}) quantity capped at ${capped} due to stock/order limit.`
          );
        }
        cart.items.push({
          productId: new mongoose.Types.ObjectId(incoming.productId),
          variantId: new mongoose.Types.ObjectId(incoming.variantId),
          qty: capped,
        });
        mergedCount += 1;
      }
    }

    await cart.save();

    const pricing = await calculateCartPricingFromDb({
      items: cart.items,
      couponCode: cart.couponCode,
      userId: auth.session.userId,
    });

    return apiJson({ pricing, mergedCount, notices });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
