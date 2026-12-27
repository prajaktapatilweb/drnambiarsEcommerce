import mongoose, { Schema, type Model } from "mongoose";

export interface IDeliveryCharge {
  _id: mongoose.Types.ObjectId;
  zone: string;
  state: string | null;
  pincodePrefix: string | null;
  feePaise: number;
  freeAbovePaise: number | null;
  isActive: boolean;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const DeliveryChargeSchema = new Schema<IDeliveryCharge>(
  {
    zone: {
      type: String,
      required: true,
      trim: true,
    },
    state: {
      type: String,
      default: null,
      trim: true,
    },
    pincodePrefix: {
      type: String,
      default: null,
      trim: true,
    },
    feePaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "feePaise must be an integer",
      },
    },
    freeAbovePaise: {
      type: Number,
      default: null,
      min: 0,
      validate: {
        validator: (value: number | null) => value === null || Number.isInteger(value),
        message: "freeAbovePaise must be an integer or null",
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    updatedBy: {
      type: String,
      required: true,
      default: "dev-admin-stub",
      trim: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

DeliveryChargeSchema.index({ isActive: 1, zone: 1 });
DeliveryChargeSchema.index({ state: 1, pincodePrefix: 1 });

export const DeliveryCharge: Model<IDeliveryCharge> =
  (mongoose.models.DeliveryCharge as Model<IDeliveryCharge> | undefined) ??
  mongoose.model<IDeliveryCharge>("DeliveryCharge", DeliveryChargeSchema);
