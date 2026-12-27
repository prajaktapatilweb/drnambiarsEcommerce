import mongoose, { Schema, type Model } from "mongoose";

export const PAYMENT_ATTEMPT_TYPES = ["payment", "refund", "auto_refund"] as const;
export type PaymentAttemptType = (typeof PAYMENT_ATTEMPT_TYPES)[number];

export const PAYMENT_ATTEMPT_STATUSES = [
  "created",
  "authorized",
  "captured",
  "failed",
  "refund_initiated",
  "refunded",
  "refund_failed",
] as const;
export type PaymentAttemptStatus = (typeof PAYMENT_ATTEMPT_STATUSES)[number];

export interface IPaymentAttempt {
  _id: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  razorpayRefundId: string | null;
  type: PaymentAttemptType;
  amountPaise: number;
  currency: "INR";
  status: PaymentAttemptStatus;
  reason: string | null;
  idempotencyKey: string;
  initiatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentAttemptSchema = new Schema<IPaymentAttempt>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    razorpayOrderId: {
      type: String,
      required: true,
      trim: true,
    },
    razorpayPaymentId: {
      type: String,
      default: null,
      trim: true,
    },
    razorpayRefundId: {
      type: String,
      default: null,
      trim: true,
    },
    type: {
      type: String,
      enum: PAYMENT_ATTEMPT_TYPES,
      required: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "amountPaise must be an integer",
      },
    },
    currency: {
      type: String,
      enum: ["INR"],
      default: "INR",
      required: true,
    },
    status: {
      type: String,
      enum: PAYMENT_ATTEMPT_STATUSES,
      default: "created",
      required: true,
    },
    reason: {
      type: String,
      default: null,
      trim: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    initiatedBy: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "payments",
  }
);

PaymentAttemptSchema.index(
  { razorpayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      type: "payment",
      razorpayPaymentId: { $type: "string" },
    },
  }
);
PaymentAttemptSchema.index({ orderId: 1, createdAt: -1 });
PaymentAttemptSchema.index({ razorpayOrderId: 1 });

export const PaymentAttempt: Model<IPaymentAttempt> =
  (mongoose.models.PaymentAttempt as Model<IPaymentAttempt> | undefined) ??
  mongoose.model<IPaymentAttempt>("PaymentAttempt", PaymentAttemptSchema);
