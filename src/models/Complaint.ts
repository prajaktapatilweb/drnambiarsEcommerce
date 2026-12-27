import mongoose, { Schema, type Model } from "mongoose";
import {
  COMPLAINT_CATEGORIES,
  type ComplaintCategory,
} from "@/lib/validators/compliance";

export { COMPLAINT_CATEGORIES, type ComplaintCategory };

export const COMPLAINT_STATUSES = [
  "open",
  "acknowledged",
  "resolved",
] as const;

export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export interface IComplaint {
  _id: mongoose.Types.ObjectId;
  referenceNumber: string;
  userId: mongoose.Types.ObjectId | null;
  name: string;
  email: string;
  phone: string;
  orderNumber: string | null;
  category: ComplaintCategory;
  message: string;
  status: ComplaintStatus;
  acknowledgedAt: Date | null;
  resolvedAt: Date | null;
  createdAt: Date;
}

const complaintSchema = new Schema<IComplaint>(
  {
    referenceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 40,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 180,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
    },
    orderNumber: {
      type: String,
      trim: true,
      maxlength: 60,
      default: null,
    },
    category: {
      type: String,
      enum: COMPLAINT_CATEGORIES,
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2500,
    },
    status: {
      type: String,
      enum: COMPLAINT_STATUSES,
      required: true,
      default: "open",
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
  },
  {
    timestamps: false,
    collection: "complaints",
    strict: true,
  }
);

complaintSchema.index({ status: 1, createdAt: 1 });

export const Complaint: Model<IComplaint> =
  (mongoose.models.Complaint as Model<IComplaint> | undefined) ??
  mongoose.model<IComplaint>("Complaint", complaintSchema);
