import mongoose, { Schema, type Model } from "mongoose";

export const INVENTORY_MOVEMENT_TYPES = [
  "reserve",
  "commit",
  "release",
  "restock",
  "adjust",
] as const;
export type InventoryMovementType = (typeof INVENTORY_MOVEMENT_TYPES)[number];

export interface IInventoryMovement {
  _id: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  variantId: mongoose.Types.ObjectId;
  batchId: mongoose.Types.ObjectId;
  type: InventoryMovementType;
  qtyDelta: number;
  reservedDelta: number;
  orderId: mongoose.Types.ObjectId | null;
  reservationId: mongoose.Types.ObjectId | null;
  actor: string;
  reason: string;
  createdAt: Date;
}

const InventoryMovementSchema = new Schema<IInventoryMovement>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    variantId: { type: Schema.Types.ObjectId, ref: "Variant", required: true },
    batchId: { type: Schema.Types.ObjectId, ref: "Batch", required: true },
    type: {
      type: String,
      enum: INVENTORY_MOVEMENT_TYPES,
      required: true,
    },
    qtyDelta: {
      type: Number,
      required: true,
      validate: Number.isInteger,
    },
    reservedDelta: {
      type: Number,
      required: true,
      validate: Number.isInteger,
    },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    reservationId: {
      type: Schema.Types.ObjectId,
      ref: "InventoryReservation",
      default: null,
    },
    actor: { type: String, required: true, trim: true },
    reason: { type: String, required: true, trim: true, maxlength: 240 },
    createdAt: { type: Date, default: () => new Date(), required: true },
  },
  {
    versionKey: false,
    collection: "inventoryMovements",
  }
);

InventoryMovementSchema.index({ batchId: 1, createdAt: -1 });
InventoryMovementSchema.index({ orderId: 1 });
InventoryMovementSchema.index({ reservationId: 1 });

export const InventoryMovement: Model<IInventoryMovement> =
  (mongoose.models.InventoryMovement as Model<IInventoryMovement> | undefined) ??
  mongoose.model<IInventoryMovement>("InventoryMovement", InventoryMovementSchema);
