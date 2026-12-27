import mongoose, { Schema, type Model } from "mongoose";

export const RESERVATION_STATUSES = [
  "active",
  "converted",
  "released",
  "expired",
] as const;

export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export interface IInventoryReservationItem {
  productId: mongoose.Types.ObjectId;
  variantId: mongoose.Types.ObjectId;
  batchId: mongoose.Types.ObjectId;
  qty: number;
}

export interface IInventoryReservation {
  _id: mongoose.Types.ObjectId;
  checkoutId: string;
  userId: mongoose.Types.ObjectId;
  items: IInventoryReservationItem[];
  status: ReservationStatus;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryReservationItemSchema = new Schema<IInventoryReservationItem>(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    variantId: {
      type: Schema.Types.ObjectId,
      ref: "Variant",
      required: true,
    },
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "qty must be an integer",
      },
    },
  },
  { _id: false }
);

const InventoryReservationSchema = new Schema<IInventoryReservation>(
  {
    checkoutId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    items: {
      type: [InventoryReservationItemSchema],
      required: true,
      validate: {
        validator: (items: IInventoryReservationItem[]) => items.length > 0,
        message: "Reservation must contain at least one item",
      },
    },
    status: {
      type: String,
      enum: RESERVATION_STATUSES,
      default: "active",
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "stockReservations",
  }
);

InventoryReservationSchema.index({ status: 1, expiresAt: 1 });
InventoryReservationSchema.index({ userId: 1, status: 1 });

export const InventoryReservation: Model<IInventoryReservation> =
  (mongoose.models.InventoryReservation as Model<IInventoryReservation> | undefined) ??
  mongoose.model<IInventoryReservation>(
    "InventoryReservation",
    InventoryReservationSchema
  );
