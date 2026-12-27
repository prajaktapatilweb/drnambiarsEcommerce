import mongoose, { Schema, type Model } from "mongoose";

export type CouponType = "flat_paise" | "percent";

export interface ICoupon {
  _id: mongoose.Types.ObjectId;
  code: string;
  type: CouponType;
  value: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  startsAt: Date;
  endsAt: Date;
  usageLimit: number | null;
  usedCount: number;
  perUserLimit: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CouponSchema = new Schema<ICoupon>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    type: {
      type: String,
      enum: ["flat_paise", "percent"],
      required: true,
    },
    value: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "value must be an integer (paise for flat_paise, whole % for percent)",
      },
    },
    minOrderPaise: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "minOrderPaise must be an integer",
      },
    },
    maxDiscountPaise: {
      type: Number,
      default: null,
      min: 0,
      validate: {
        validator: (value: number | null) => value === null || Number.isInteger(value),
        message: "maxDiscountPaise must be an integer or null",
      },
    },
    startsAt: {
      type: Date,
      required: true,
    },
    endsAt: {
      type: Date,
      required: true,
    },
    usageLimit: {
      type: Number,
      default: null,
      min: 1,
      validate: {
        validator: (value: number | null) => value === null || Number.isInteger(value),
        message: "usageLimit must be an integer or null",
      },
    },
    usedCount: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "usedCount must be an integer",
      },
    },
    perUserLimit: {
      type: Number,
      default: 1,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "perUserLimit must be an integer",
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

CouponSchema.index({ isActive: 1, startsAt: 1, endsAt: 1 });

export const Coupon: Model<ICoupon> =
  (mongoose.models.Coupon as Model<ICoupon> | undefined) ??
  mongoose.model<ICoupon>("Coupon", CouponSchema);
