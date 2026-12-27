import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";
import {
  queueOrderDeliveredEmail,
  queueOrderShippedEmail,
} from "@/lib/email-notifications";
import { getServerShippingEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import {
  Order,
  Shipment,
  User,
  Variant,
  type IShipment,
} from "@/models";
import {
  canTransitionShipmentStatus,
  getCourierProvider,
} from "./index";
import type { ParsedCourierWebhookEvent } from "./types";

export class DuplicateShipmentError extends Error {
  readonly existingShipmentId: string;

  constructor(orderNumber: string, existingShipmentId: string) {
    super(
      `Shipment already exists for order ${orderNumber} (shipmentId: ${existingShipmentId}).`
    );
    this.name = "DuplicateShipmentError";
    this.existingShipmentId = existingShipmentId;
  }
}

export class ShipmentEligibilityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShipmentEligibilityError";
  }
}

export interface CreateShipmentForOrderInput {
  orderId: string;
  courierCompanyId?: number;
  weightGrams?: number;
  lengthCm?: number;
  breadthCm?: number;
  heightCm?: number;
}

/**
 * Pushes a paid/packed order to the configured courier provider (Shiprocket by default),
 * assigns an AWB, and stores all identifiers in the Shipment model.
 * Strictly guards against creating duplicate shipments if a shipmentId already exists.
 */
export async function createShipmentForOrder(
  input: CreateShipmentForOrderInput
): Promise<IShipment> {
  await connectToDatabase();

  if (!mongoose.Types.ObjectId.isValid(input.orderId)) {
    throw new ShipmentEligibilityError("Invalid order ID.");
  }

  const order = await Order.findById(input.orderId).lean();
  if (!order) {
    throw new ShipmentEligibilityError("Order not found.");
  }

  if (order.orderStatus !== "paid") {
    throw new ShipmentEligibilityError(
      `Order ${order.orderNumber} is not eligible for shipment (status: ${order.orderStatus}).`
    );
  }

  if (
    order.fulfilmentStatus !== "unfulfilled" &&
    order.fulfilmentStatus !== "packed"
  ) {
    throw new ShipmentEligibilityError(
      `Order ${order.orderNumber} cannot be shipped from fulfilment status "${order.fulfilmentStatus}".`
    );
  }

  // Strict duplicate shipment guard before calling external courier API.
  const existing = await Shipment.findOne({ orderId: order._id }).lean();
  if (existing && existing.shipmentId) {
    throw new DuplicateShipmentError(order.orderNumber, existing.shipmentId);
  }

  const user = await User.findById(order.userId)
    .select({ email: 1, name: 1 })
    .lean();
  if (!user?.email) {
    throw new ShipmentEligibilityError(
      "Customer email is missing for courier booking."
    );
  }

  const shippingEnv = getServerShippingEnv();
  let computedWeightGrams = input.weightGrams ?? 0;

  if (computedWeightGrams <= 0) {
    const variantIds = order.items.map((item) => item.variantId);
    const variants = await Variant.find({ _id: { $in: variantIds } })
      .select({ weightGrams: 1 })
      .lean();
    const weightMap = new Map(
      variants.map((v) => [v._id.toString(), v.weightGrams])
    );
    computedWeightGrams = order.items.reduce((sum, item) => {
      const unitWeight =
        weightMap.get(item.variantId.toString()) ??
        shippingEnv.SHIPPING_DEFAULT_WEIGHT_GRAMS;
      return sum + Math.max(1, unitWeight) * item.qty;
    }, 0);
  }

  const weightGrams = Math.max(
    50,
    computedWeightGrams || shippingEnv.SHIPPING_DEFAULT_WEIGHT_GRAMS
  );

  const courier = getCourierProvider();
  const created = await courier.createShipment({
    orderId: order._id.toString(),
    orderNumber: order.orderNumber,
    orderDate: order.paidAt ?? order.createdAt,
    items: order.items.map((item) => ({
      sku: item.sku,
      name: `${item.title} (${item.variantLabel})`,
      units: item.qty,
      sellingPricePaise: item.unitPricePaise,
      hsnCode: item.hsnCode || undefined,
    })),
    subtotalPaise: order.subtotalPaise,
    weightGrams,
    lengthCm: input.lengthCm ?? shippingEnv.SHIPPING_DEFAULT_LENGTH_CM,
    breadthCm: input.breadthCm ?? shippingEnv.SHIPPING_DEFAULT_BREADTH_CM,
    heightCm: input.heightCm ?? shippingEnv.SHIPPING_DEFAULT_HEIGHT_CM,
    shippingAddress: {
      recipient: order.shippingAddressSnapshot.recipient,
      phone: order.shippingAddressSnapshot.phone,
      email: user.email,
      addressLine1: order.shippingAddressSnapshot.addressLine1,
      addressLine2: order.shippingAddressSnapshot.addressLine2,
      city: order.shippingAddressSnapshot.city,
      state: order.shippingAddressSnapshot.state,
      pincode: order.shippingAddressSnapshot.pincode,
      country: order.shippingAddressSnapshot.country || "India",
    },
    courierCompanyId: input.courierCompanyId,
  });

  const now = new Date();
  let shipmentDoc: IShipment;

  try {
    shipmentDoc = await Shipment.create({
      orderId: order._id,
      orderNumber: order.orderNumber,
      provider: created.provider,
      shiprocketOrderId: created.shiprocketOrderId,
      shipmentId: created.shipmentId,
      awbCode: created.awbCode,
      courierName: created.courierName,
      courierCompanyId: created.courierCompanyId,
      trackingUrl: created.trackingUrl,
      status: created.status,
      rawCourierStatus: created.rawStatus,
      events: [
        {
          status: created.status,
          rawStatus: created.rawStatus ?? created.status,
          activity: created.awbCode
            ? "AWB assigned & shipment created"
            : "Shipment created (AWB pending)",
          location: "",
          timestamp: now,
        },
      ],
      lastSyncedAt: now,
      shippedAt: created.status === "shipped" ? now : null,
      deliveredAt: null,
    });
  } catch (err: unknown) {
    const maybeMongo = err as { code?: number };
    if (maybeMongo?.code === 11000) {
      const winner = await Shipment.findOne({ orderId: order._id }).lean();
      if (winner?.shipmentId) {
        throw new DuplicateShipmentError(order.orderNumber, winner.shipmentId);
      }
    }
    throw err;
  }

  await Order.updateOne(
    { _id: order._id },
    {
      $set: {
        fulfilmentStatus: created.status,
        shipment: {
          provider: created.provider,
          awb: created.awbCode,
          trackingUrl: created.trackingUrl,
          status: created.status,
        },
      },
    }
  );

  if (created.status === "shipped") {
    void queueOrderShippedEmail({
      to: user.email,
      customerName: user.name || order.shippingAddressSnapshot.recipient,
      orderNumber: order.orderNumber,
      orderId: order._id.toString(),
      awbCode: created.awbCode,
      courierName: created.courierName,
      trackingUrl: created.trackingUrl,
    });
  }

  logger.info(
    {
      event: "shipment_created",
      orderNumber: order.orderNumber,
      provider: created.provider,
      shipmentId: created.shipmentId,
      hasAwb: Boolean(created.awbCode),
      status: created.status,
    },
    "Shipment created and persisted"
  );

  return shipmentDoc;
}

export interface TrackingWebhookApplyResult {
  matched: boolean;
  transitioned: boolean;
  previousStatus: string | null;
  newStatus: string | null;
  orderNumber: string | null;
}

/**
 * Applies a parsed courier tracking webhook event monotonically:
 *   packed -> shipped -> out_for_delivery -> delivered
 * Never regresses a final state (delivered, cancelled, returned).
 * Enqueues shipped and delivered customer emails once on transition.
 */
export async function applyTrackingUpdateFromWebhook(
  event: ParsedCourierWebhookEvent
): Promise<TrackingWebhookApplyResult> {
  await connectToDatabase();

  const orFilters: Array<Record<string, string>> = [];
  if (event.awbCode) orFilters.push({ awbCode: event.awbCode });
  if (event.shipmentId) orFilters.push({ shipmentId: event.shipmentId });
  if (event.orderNumber) orFilters.push({ orderNumber: event.orderNumber });

  if (orFilters.length === 0) {
    return {
      matched: false,
      transitioned: false,
      previousStatus: null,
      newStatus: null,
      orderNumber: null,
    };
  }

  const shipment = await Shipment.findOne({ $or: orFilters });
  if (!shipment) {
    logger.warn(
      {
        event: "tracking_webhook_unmatched",
        provider: event.provider,
        awbCode: event.awbCode,
        shipmentId: event.shipmentId,
      },
      "No matching Shipment found for tracking webhook"
    );
    return {
      matched: false,
      transitioned: false,
      previousStatus: null,
      newStatus: null,
      orderNumber: null,
    };
  }

  const previousStatus = shipment.status;
  const now = new Date();
  let transitioned = false;

  if (event.awbCode && !shipment.awbCode) {
    shipment.awbCode = event.awbCode;
  }
  if (event.courierName && !shipment.courierName) {
    shipment.courierName = event.courierName;
  }
  if (event.trackingUrl && !shipment.trackingUrl) {
    shipment.trackingUrl = event.trackingUrl;
  }
  shipment.rawCourierStatus = event.rawStatus || shipment.rawCourierStatus;
  shipment.lastSyncedAt = now;

  if (
    event.mappedStatus &&
    canTransitionShipmentStatus(shipment.status, event.mappedStatus)
  ) {
    shipment.status = event.mappedStatus;
    transitioned = true;
    if (event.mappedStatus === "shipped" && !shipment.shippedAt) {
      shipment.shippedAt = event.timestamp;
    }
    if (event.mappedStatus === "delivered" && !shipment.deliveredAt) {
      shipment.deliveredAt = event.timestamp;
    }
  }

  // Record scan history entry (deduped by rawStatus + timestamp second).
  const eventTsKey = Math.floor(event.timestamp.getTime() / 1000);
  const alreadyRecorded = shipment.events.some(
    (e) =>
      e.rawStatus === event.rawStatus &&
      Math.floor(e.timestamp.getTime() / 1000) === eventTsKey
  );
  if (!alreadyRecorded && event.rawStatus) {
    shipment.events.push({
      status: event.mappedStatus ?? shipment.status,
      rawStatus: event.rawStatus,
      activity: event.activity,
      location: event.location,
      timestamp: event.timestamp,
    });
  }

  await shipment.save();

  const orderUpdate: Record<string, unknown> = {
    "shipment.provider": shipment.provider,
    "shipment.awb": shipment.awbCode,
    "shipment.trackingUrl": shipment.trackingUrl,
    "shipment.status": shipment.status,
  };
  if (transitioned) {
    orderUpdate.fulfilmentStatus = shipment.status;
  }
  await Order.updateOne({ _id: shipment.orderId }, { $set: orderUpdate });

  if (transitioned && (shipment.status === "shipped" || shipment.status === "delivered")) {
    const order = await Order.findById(shipment.orderId)
      .select({ userId: 1, orderNumber: 1, shippingAddressSnapshot: 1 })
      .lean();
    if (order) {
      const user = await User.findById(order.userId)
        .select({ email: 1, name: 1 })
        .lean();
      if (user?.email) {
        if (shipment.status === "shipped") {
          void queueOrderShippedEmail({
            to: user.email,
            customerName: user.name || order.shippingAddressSnapshot.recipient,
            orderNumber: order.orderNumber,
            orderId: order._id.toString(),
            awbCode: shipment.awbCode,
            courierName: shipment.courierName,
            trackingUrl: shipment.trackingUrl,
          });
        } else if (shipment.status === "delivered") {
          void queueOrderDeliveredEmail({
            to: user.email,
            customerName: user.name || order.shippingAddressSnapshot.recipient,
            orderNumber: order.orderNumber,
            orderId: order._id.toString(),
            awbCode: shipment.awbCode,
          });
        }
      }
    }
  }

  logger.info(
    {
      event: "tracking_webhook_applied",
      orderNumber: shipment.orderNumber,
      previousStatus,
      newStatus: shipment.status,
      transitioned,
    },
    "Courier tracking update processed"
  );

  return {
    matched: true,
    transitioned,
    previousStatus,
    newStatus: shipment.status,
    orderNumber: shipment.orderNumber,
  };
}
