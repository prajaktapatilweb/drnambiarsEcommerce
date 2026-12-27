import mongoose, { Schema, type Model } from "mongoose";

export interface IAddress {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  recipient: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  pincode: string;
  city: string;
  state: string;
  country: string;
  label: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AddressSchema = new Schema<IAddress>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    recipient: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
    },
    addressLine1: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    addressLine2: {
      type: String,
      default: "",
      trim: true,
      maxlength: 200,
    },
    landmark: {
      type: String,
      default: "",
      trim: true,
      maxlength: 120,
    },
    pincode: {
      type: String,
      required: true,
      trim: true,
      match: /^[1-9]\d{5}$/,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    state: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    country: {
      type: String,
      required: true,
      default: "India",
      trim: true,
      maxlength: 60,
    },
    label: {
      type: String,
      default: "Home",
      trim: true,
      maxlength: 40,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

AddressSchema.index({ userId: 1, isDefault: -1, createdAt: -1 });

export const Address: Model<IAddress> =
  (mongoose.models.Address as Model<IAddress> | undefined) ??
  mongoose.model<IAddress>("Address", AddressSchema);
