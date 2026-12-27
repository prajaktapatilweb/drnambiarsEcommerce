import mongoose, { Schema, type Model } from "mongoose";

export interface IVariant {
  _id: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  sku: string;
  label: string;
  mrpPaise: number;
  salePricePaise: number | null;
  weightGrams: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const VariantSchema = new Schema<IVariant>(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    sku: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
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
    weightGrams: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "weightGrams must be an integer",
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

VariantSchema.index({ productId: 1, isActive: 1 });

export const Variant: Model<IVariant> =
  (mongoose.models.Variant as Model<IVariant> | undefined) ??
  mongoose.model<IVariant>("Variant", VariantSchema);
