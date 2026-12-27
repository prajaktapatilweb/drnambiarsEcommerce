import mongoose, { Schema, type Model } from "mongoose";

export const RETURN_REQUEST_STATUSES = [
  "requested",
  "approved",
  "received",
  "inspected_restocked",
  "inspected_damaged",
  "rejected",
] as const;
export type ReturnRequestStatus = (typeof RETURN_REQUEST_STATUSES)[number];

export interface IReturnRequestItem {
  variantId: mongoose.Types.ObjectId;
  sku: string;
  title: string;
  qty: number;
}

export interface IReturnRequest {
  _id: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  userId: mongoose.Types.ObjectId;
  items: IReturnRequestItem[];
  reason: string;
  evidence: string[];
  status: ReturnRequestStatus;
  adminNotes: string | null;
  inspectionNotes: string | null;
  approvedBy: string | null;
  approvedAt: Date | null;
  receivedBy: string | null;
  receivedAt: Date | null;
  inspectedBy: string | null;
  inspectedAt: Date | null;
  rejectedBy: string | null;
  rejectedAt: Date | null;
  restockCompleted: boolean;
  restockMovementIds: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const ReturnRequestItemSchema = new Schema<IReturnRequestItem>(
  {
    variantId: { type: Schema.Types.ObjectId, ref: "Variant", required: true },
    sku: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    qty: { type: Number, required: true, min: 1, validate: Number.isInteger },
  },
  { _id: false }
);

const ReturnRequestSchema = new Schema<IReturnRequest>(
  {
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
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    items: {
      type: [ReturnRequestItemSchema],
      required: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    evidence: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: RETURN_REQUEST_STATUSES,
      default: "requested",
      required: true,
    },
    adminNotes: { type: String, default: null, trim: true },
    inspectionNotes: { type: String, default: null, trim: true },
    approvedBy: { type: String, default: null },
    approvedAt: { type: Date, default: null },
    receivedBy: { type: String, default: null },
    receivedAt: { type: Date, default: null },
    inspectedBy: { type: String, default: null },
    inspectedAt: { type: Date, default: null },
    rejectedBy: { type: String, default: null },
    rejectedAt: { type: Date, default: null },
    restockCompleted: { type: Boolean, default: false, required: true },
    restockMovementIds: { type: [Schema.Types.ObjectId], default: [] },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "returnRequests",
  }
);

ReturnRequestSchema.index({ orderId: 1, createdAt: -1 });
ReturnRequestSchema.index({ userId: 1, createdAt: -1 });
ReturnRequestSchema.index({ status: 1, createdAt: -1 });

export const ReturnRequest: Model<IReturnRequest> =
  (mongoose.models.ReturnRequest as Model<IReturnRequest> | undefined) ??
  mongoose.model<IReturnRequest>("ReturnRequest", ReturnRequestSchema);
