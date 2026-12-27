import mongoose, { Schema, type Model } from "mongoose";

export interface IPriceHistory {
  _id: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  variantId: mongoose.Types.ObjectId | null;
  mrpPaise: number;
  salePricePaise: number | null;
  effectivePricePaise: number;
  changedBy: string;
  changedAt: Date;
}

const PriceHistorySchema = new Schema<IPriceHistory>(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    variantId: {
      type: Schema.Types.ObjectId,
      ref: "Variant",
      default: null,
    },
    mrpPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "mrpPaise must be an integer",
      },
    },
    salePricePaise: {
      type: Number,
      default: null,
      min: 0,
      validate: {
        validator: (value: number | null) => value === null || Number.isInteger(value),
        message: "salePricePaise must be an integer or null",
      },
    },
    effectivePricePaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "effectivePricePaise must be an integer",
      },
    },
    changedBy: {
      type: String,
      required: true,
      trim: true,
    },
    changedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

PriceHistorySchema.index({ productId: 1, changedAt: -1 });
PriceHistorySchema.index({ variantId: 1, changedAt: -1 });

export const PriceHistory: Model<IPriceHistory> =
  (mongoose.models.PriceHistory as Model<IPriceHistory> | undefined) ??
  mongoose.model<IPriceHistory>("PriceHistory", PriceHistorySchema);
