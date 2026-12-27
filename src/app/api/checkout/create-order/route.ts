import mongoose from "mongoose";
import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  handleRouteError,
} from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { getServerRazorpayEnv } from "@/lib/env";
import { calculateCartPricingFromDb } from "@/lib/pricing-server";
import { requireAuth, requireOwnership } from "@/lib/rbac";
import { createRazorpayOrder } from "@/lib/razorpay";
import { createCheckoutOrderSchema } from "@/lib/validators/checkout";
import {
  Address,
  Batch,
  Cart,
  InventoryMovement,
  InventoryReservation,
  Order,
  PaymentAttempt,
  allocateOrderNumber,
} from "@/models";

class OutOfStockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OutOfStockError";
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await req.json();
    const input = createCheckoutOrderSchema.parse(rawBody);

    const razorpayEnv = getServerRazorpayEnv();
    await connectToDatabase();

    // Idempotency: return existing order if checkoutIntentKey was already used.
    const existingOrder = await Order.findOne({
      checkoutIntentKey: input.checkoutIntentKey,
    }).lean();

    if (existingOrder) {
      const ownerCheck = await requireOwnership(
        undefined,
        existingOrder.userId.toString()
      );
      if (!ownerCheck.ok) return ownerCheck.response;

      return apiJson({
        reused: true,
        order: {
          orderNumber: existingOrder.orderNumber,
          orderStatus: existingOrder.orderStatus,
          paymentStatus: existingOrder.paymentStatus,
          grandTotalPaise: existingOrder.grandTotalPaise,
          currency: existingOrder.currency,
          razorpayOrderId: existingOrder.razorpayOrderId,
          razorpayKeyId: razorpayEnv.RAZORPAY_KEY_ID,
        },
      });
    }

    const address = await Address.findById(input.addressId).lean();
    if (!address) {
      return apiError("NOT_FOUND", "Delivery address not found.", 404, auth.requestId);
    }

    const ownerCheck = await requireOwnership(undefined, address.userId.toString());
    if (!ownerCheck.ok) return ownerCheck.response;

    const cart = await Cart.findOne({ userId: auth.session.userId }).lean();
    if (!cart || cart.items.length === 0) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        "Your cart is empty.",
        422,
        auth.requestId
      );
    }

    const pricing = await calculateCartPricingFromDb({
      items: cart.items,
      couponCode: cart.couponCode,
      userId: auth.session.userId,
      buyerState: address.state,
      buyerPincode: address.pincode,
    });

    if (!pricing.isCheckoutEligible) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        pricing.blockingIssues[0] ?? "One or more cart items are unavailable for checkout.",
        422,
        auth.requestId
      );
    }

    const reservationTtlMs = razorpayEnv.CHECKOUT_RESERVATION_TTL_MINUTES * 60 * 1000;
    const expiresAt = new Date(Date.now() + reservationTtlMs);

    const session = await mongoose.startSession();
    let createdOrderId: mongoose.Types.ObjectId | null = null;
    let createdOrderNumber = "";
    let createdReservationId: mongoose.Types.ObjectId | null = null;

    try {
      await session.withTransaction(async () => {
        const now = new Date();
        const reservedItems: Array<{
          productId: mongoose.Types.ObjectId;
          variantId: mongoose.Types.ObjectId;
          batchId: mongoose.Types.ObjectId;
          qty: number;
        }> = [];
        const batchNumbersByVariant = new Map<string, string[]>();

        // Atomically reserve stock FEFO (earliest unexpired batch first).
        for (const line of pricing.items) {
          let remaining = line.qty;
          const candidateBatches = await Batch.find({
            variantId: new mongoose.Types.ObjectId(line.variantId),
            isActive: true,
            expiryDate: { $gt: now },
          })
            .sort({ expiryDate: 1 })
            .session(session);

          const usedBatchNumbers: string[] = [];

          for (const batch of candidateBatches) {
            if (remaining <= 0) break;
            const available = Math.max(0, batch.stockQty - batch.reservedQty);
            if (available <= 0) continue;
            const take = Math.min(available, remaining);

            const updated = await Batch.updateOne(
              {
                _id: batch._id,
                $expr: {
                  $gte: [{ $subtract: ["$stockQty", "$reservedQty"] }, take],
                },
              },
              { $inc: { reservedQty: take } },
              { session }
            );

            if (updated.modifiedCount === 1) {
              remaining -= take;
              usedBatchNumbers.push(batch.batchNumber);
              reservedItems.push({
                productId: new mongoose.Types.ObjectId(line.productId),
                variantId: new mongoose.Types.ObjectId(line.variantId),
                batchId: batch._id,
                qty: take,
              });
            }
          }

          if (remaining > 0) {
            throw new OutOfStockError(
              `${line.productName} (${line.variantLabel}) does not have enough available stock.`
            );
          }

          batchNumbersByVariant.set(line.variantId, usedBatchNumbers);
        }

        const [reservation] = await InventoryReservation.create(
          [
            {
              checkoutId: input.checkoutIntentKey,
              userId: new mongoose.Types.ObjectId(auth.session.userId),
              items: reservedItems,
              status: "active",
              expiresAt,
            },
          ],
          { session }
        );
        createdReservationId = reservation!._id;

        const orderNumber = await allocateOrderNumber(session);
        createdOrderNumber = orderNumber;

        const [order] = await Order.create(
          [
            {
              orderNumber,
              checkoutIntentKey: input.checkoutIntentKey,
              userId: new mongoose.Types.ObjectId(auth.session.userId),
              reservationId: reservation!._id,
              orderStatus: "awaiting_payment",
              paymentStatus: "pending",
              fulfilmentStatus: "unfulfilled",
              currency: "INR",
              items: pricing.items.map((line) => ({
                productId: new mongoose.Types.ObjectId(line.productId),
                variantId: new mongoose.Types.ObjectId(line.variantId),
                sku: line.sku,
                title: line.productName,
                variantLabel: line.variantLabel,
                hsnCode: line.hsnCode,
                gstPercent: line.gstPercent,
                batchNumbers: batchNumbersByVariant.get(line.variantId) ?? [],
                unitMrpPaise: line.unitMrpPaise,
                unitPricePaise: line.unitEffectivePricePaise,
                qty: line.qty,
                lineSubtotalPaise: line.lineSubtotalPaise,
                lineDiscountPaise: line.lineCouponDiscountPaise,
                taxablePaise: line.taxablePaise,
                cgstPaise: line.cgstPaise,
                sgstPaise: line.sgstPaise,
                igstPaise: line.igstPaise,
                totalTaxPaise: line.totalTaxPaise,
                lineTotalPaise: line.lineTotalPaise,
              })),
              mrpTotalPaise: pricing.mrpTotalPaise,
              saleSavingsPaise: pricing.saleSavingsPaise,
              subtotalPaise: pricing.subtotalPaise,
              discountPaise: pricing.discountPaise,
              couponCode: pricing.coupon.applied ? pricing.coupon.code : null,
              deliveryFeePaise: pricing.deliveryFeePaise,
              taxableTotalPaise: pricing.taxableTotalPaise,
              cgstTotalPaise: pricing.cgstTotalPaise,
              sgstTotalPaise: pricing.sgstTotalPaise,
              igstTotalPaise: pricing.igstTotalPaise,
              totalTaxPaise: pricing.totalTaxPaise,
              grandTotalPaise: pricing.grandTotalPaise,
              shippingAddressSnapshot: {
                recipient: address.recipient,
                phone: address.phone,
                addressLine1: address.addressLine1,
                addressLine2: address.addressLine2,
                landmark: address.landmark,
                pincode: address.pincode,
                city: address.city,
                state: address.state,
                country: address.country,
              },
              sellerSnapshot: {
                legalName: process.env.SELLER_LEGAL_NAME?.trim() || "[Pending client]",
                state: process.env.SELLER_STATE?.trim() || "",
                gstin: process.env.SELLER_GSTIN?.trim() || "[Pending client]",
              },
              isAdultConfirmed: true,
              razorpayOrderId: null,
              razorpayPaymentId: null,
              invoiceNumber: null,
            },
          ],
          { session }
        );
        createdOrderId = order!._id;

        await InventoryMovement.insertMany(
          reservedItems.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            batchId: item.batchId,
            type: "reserve",
            qtyDelta: 0,
            reservedDelta: item.qty,
            orderId: order!._id,
            reservationId: reservation!._id,
            actor: auth.session.userId,
            reason: `Stock reserved for checkout ${orderNumber}`,
          })),
          { session }
        );
      });
    } finally {
      await session.endSession();
    }

    if (!createdOrderId) {
      return apiError(
        "INTERNAL_ERROR",
        "Could not create checkout order.",
        500,
        auth.requestId
      );
    }

    // Create Razorpay Order on the server (prepaid only, integer paise, INR).
    let razorpayOrder;
    try {
      razorpayOrder = await createRazorpayOrder({
        amountPaise: pricing.grandTotalPaise,
        receipt: createdOrderNumber,
        notes: {
          order_number: createdOrderNumber,
          checkout_intent_key: input.checkoutIntentKey,
        },
      });
    } catch {
      // Compensating release if Razorpay order creation fails.
      const releaseSession = await mongoose.startSession();
      try {
        await releaseSession.withTransaction(async () => {
          if (createdReservationId) {
            const resDoc = await InventoryReservation.findOneAndUpdate(
              { _id: createdReservationId, status: "active" },
              { $set: { status: "released" } },
              { new: true, session: releaseSession }
            );
            if (resDoc) {
              for (const item of resDoc.items) {
                await Batch.updateOne(
                  { _id: item.batchId, reservedQty: { $gte: item.qty } },
                  { $inc: { reservedQty: -item.qty } },
                  { session: releaseSession }
                );
                await InventoryMovement.create(
                  [
                    {
                      productId: item.productId,
                      variantId: item.variantId,
                      batchId: item.batchId,
                      type: "release",
                      qtyDelta: 0,
                      reservedDelta: -item.qty,
                      orderId: createdOrderId,
                      reservationId: resDoc._id,
                      actor: "system:razorpay-init-rollback",
                      reason: `Released after Razorpay order creation failure (${createdOrderNumber})`,
                    },
                  ],
                  { session: releaseSession }
                );
              }
            }
          }
          await Order.updateOne(
            { _id: createdOrderId },
            {
              $set: {
                orderStatus: "cancelled",
                paymentStatus: "failed",
                fulfilmentStatus: "cancelled",
                cancelledAt: new Date(),
              },
            },
            { session: releaseSession }
          );
        });
      } finally {
        await releaseSession.endSession();
      }

      return apiError(
        "INTERNAL_ERROR",
        "Payment gateway could not initialize the order. Stock hold has been released.",
        502,
        auth.requestId
      );
    }

    await Promise.all([
      Order.updateOne(
        { _id: createdOrderId },
        { $set: { razorpayOrderId: razorpayOrder.id } }
      ),
      PaymentAttempt.create({
        orderId: createdOrderId,
        razorpayOrderId: razorpayOrder.id,
        razorpayPaymentId: null,
        type: "payment",
        amountPaise: pricing.grandTotalPaise,
        currency: "INR",
        status: "created",
        reason: "Razorpay order created",
        idempotencyKey: `rzp_order:${razorpayOrder.id}`,
        initiatedBy: auth.session.userId,
      }),
    ]);

    return apiJson(
      {
        reused: false,
        order: {
          orderNumber: createdOrderNumber,
          orderStatus: "awaiting_payment",
          paymentStatus: "pending",
          grandTotalPaise: pricing.grandTotalPaise,
          currency: "INR",
          razorpayOrderId: razorpayOrder.id,
          razorpayKeyId: razorpayEnv.RAZORPAY_KEY_ID,
          reservationExpiresAt: expiresAt.toISOString(),
        },
      },
      201
    );
  } catch (error: unknown) {
    if (error instanceof OutOfStockError) {
      return apiError("CONFLICT", error.message, 409, auth.requestId);
    }
    return handleRouteError(error, auth.requestId);
  }
}
