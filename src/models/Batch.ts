import mongoose, { Schema, type Model } from "mongoose";

export interface IBatch {
  _id: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  variantId: mongoose.Types.ObjectId;
  batchNumber: string;
  mfgDate: Date;
  expiryDate: Date;
  stockQty: number;
  reservedQty: number;
  lowStockThreshold: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BatchSchema = new Schema<IBatch>(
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
    batchNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    mfgDate: {
      type: Date,
      required: true,
    },
    expiryDate: {
      type: Date,
      required: true,
    },
    stockQty: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "stockQty must be an integer",
      },
    },
    reservedQty: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "reservedQty must be an integer",
      },
    },
    lowStockThreshold: {
      type: Number,
      default: 10,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "lowStockThreshold must be an integer",
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

BatchSchema.index({ variantId: 1, batchNumber: 1 }, { unique: true });
BatchSchema.index({ expiryDate: 1 });
BatchSchema.index({ productId: 1, isActive: 1 });

export const Batch: Model<IBatch> =
  (mongoose.models.Batch as Model<IBatch> | undefined) ??
  mongoose.model<IBatch>("Batch", BatchSchema);
