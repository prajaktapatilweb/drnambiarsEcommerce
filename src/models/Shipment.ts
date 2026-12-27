import mongoose, { Schema, type Model } from "mongoose";

export const SHIPMENT_PROVIDERS = ["shiprocket", "direct"] as const;
export type ShipmentProvider = (typeof SHIPMENT_PROVIDERS)[number];

export const SHIPMENT_STATUSES = [
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "returned",
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export interface IShipmentTrackingEvent {
  status: ShipmentStatus;
  rawStatus: string;
  activity: string;
  location: string;
  timestamp: Date;
}

export interface IShipment {
  _id: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  provider: ShipmentProvider;
  shiprocketOrderId: string | null;
  shipmentId: string | null;
  awbCode: string | null;
  courierName: string | null;
  courierCompanyId: number | null;
  trackingUrl: string | null;
  status: ShipmentStatus;
  rawCourierStatus: string | null;
  events: IShipmentTrackingEvent[];
  lastSyncedAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const ShipmentTrackingEventSchema = new Schema<IShipmentTrackingEvent>(
  {
    status: {
      type: String,
      enum: SHIPMENT_STATUSES,
      required: true,
    },
    rawStatus: { type: String, required: true, trim: true },
    activity: { type: String, default: "", trim: true },
    location: { type: String, default: "", trim: true },
    timestamp: { type: Date, required: true },
  },
  { _id: false }
);

const ShipmentSchema = new Schema<IShipment>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true,
    },
    orderNumber: {
      type: String,
      required: true,
      trim: true,
    },
    provider: {
      type: String,
      enum: SHIPMENT_PROVIDERS,
      required: true,
      default: "shiprocket",
    },
    shiprocketOrderId: {
      type: String,
      default: null,
      trim: true,
    },
    shipmentId: {
      type: String,
      default: null,
      trim: true,
    },
    awbCode: {
      type: String,
      default: null,
      trim: true,
    },
    courierName: {
      type: String,
      default: null,
      trim: true,
    },
    courierCompanyId: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null) => v === null || Number.isInteger(v),
        message: "courierCompanyId must be an integer or null",
      },
    },
    trackingUrl: {
      type: String,
      default: null,
      trim: true,
    },
    status: {
      type: String,
      enum: SHIPMENT_STATUSES,
      required: true,
      default: "packed",
    },
    rawCourierStatus: {
      type: String,
      default: null,
      trim: true,
    },
    events: {
      type: [ShipmentTrackingEventSchema],
      default: [],
    },
    lastSyncedAt: {
      type: Date,
      default: null,
    },
    shippedAt: {
      type: Date,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "shipments",
  }
);

ShipmentSchema.index({ shipmentId: 1 }, { unique: true, sparse: true });
ShipmentSchema.index({ awbCode: 1 }, { unique: true, sparse: true });
ShipmentSchema.index({ orderNumber: 1 });
ShipmentSchema.index({ status: 1, updatedAt: -1 });

export const Shipment: Model<IShipment> =
  (mongoose.models.Shipment as Model<IShipment> | undefined) ??
  mongoose.model<IShipment>("Shipment", ShipmentSchema);
