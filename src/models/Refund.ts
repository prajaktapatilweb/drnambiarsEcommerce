import mongoose, { Schema, type Model } from "mongoose";

export const REFUND_TYPES = ["full", "partial", "auto_refund"] as const;
export type RefundType = (typeof REFUND_TYPES)[number];

export const REFUND_STATUSES = ["pending", "processed", "failed"] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export interface IRefund {
  _id: mongoose.Types.ObjectId;
  operationId: string;
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  returnRequestId: mongoose.Types.ObjectId | null;
  razorpayPaymentId: string;
  razorpayRefundId: string | null;
  amountPaise: number;
  currency: "INR";
  type: RefundType;
  status: RefundStatus;
  reason: string;
  creditNoteNumber: string | null;
  creditNotePdfPath: string | null;
  initiatedBy: string;
  initiatedByRole: string;
  failureReason: string | null;
  processedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const RefundSchema = new Schema<IRefund>(
  {
    operationId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    orderNumber: {
      type: String,
      required: true,
      trim: true,
    },
    returnRequestId: {
      type: Schema.Types.ObjectId,
      ref: "ReturnRequest",
      default: null,
    },
    razorpayPaymentId: {
      type: String,
      required: true,
      trim: true,
    },
    razorpayRefundId: {
      type: String,
      default: null,
      trim: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isInteger,
    },
    currency: {
      type: String,
      enum: ["INR"],
      default: "INR",
      required: true,
    },
    type: {
      type: String,
      enum: REFUND_TYPES,
      required: true,
    },
    status: {
      type: String,
      enum: REFUND_STATUSES,
      default: "pending",
      required: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    creditNoteNumber: {
      type: String,
      default: null,
      trim: true,
    },
    creditNotePdfPath: {
      type: String,
      default: null,
    },
    initiatedBy: {
      type: String,
      required: true,
      trim: true,
    },
    initiatedByRole: {
      type: String,
      required: true,
      trim: true,
    },
    failureReason: {
      type: String,
      default: null,
    },
    processedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "refunds",
  }
);

RefundSchema.index({ razorpayRefundId: 1 }, { unique: true, sparse: true });
RefundSchema.index({ creditNoteNumber: 1 }, { unique: true, sparse: true });
RefundSchema.index({ orderId: 1, createdAt: -1 });
RefundSchema.index({ status: 1, createdAt: 1 });

export const Refund: Model<IRefund> =
  (mongoose.models.Refund as Model<IRefund> | undefined) ??
  mongoose.model<IRefund>("Refund", RefundSchema);
