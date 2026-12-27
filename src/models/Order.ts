import mongoose, { Schema, type Model } from "mongoose";

export const ORDER_STATUSES = [
  "awaiting_payment",
  "paid",
  "cancelled",
  "returned",
  "refunded",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "pending",
  "authorized",
  "captured",
  "failed",
  "auto_refund_pending",
  "refunded",
  "partially_refunded",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const FULFILMENT_STATUSES = [
  "unfulfilled",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "returned",
] as const;
export type FulfilmentStatus = (typeof FULFILMENT_STATUSES)[number];

export interface IOrderLineSnapshot {
  productId: mongoose.Types.ObjectId;
  variantId: mongoose.Types.ObjectId;
  sku: string;
  title: string;
  variantLabel: string;
  hsnCode: string;
  gstPercent: number;
  batchNumbers: string[];
  unitMrpPaise: number;
  unitPricePaise: number;
  qty: number;
  lineSubtotalPaise: number;
  lineDiscountPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  lineTotalPaise: number;
}

export interface IAddressSnapshot {
  recipient: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  pincode: string;
  city: string;
  state: string;
  country: string;
}

export interface ISellerSnapshot {
  legalName: string;
  state: string;
  gstin: string;
}

export interface IOrderShipment {
  provider: string | null;
  awb: string | null;
  trackingUrl: string | null;
  status: string | null;
}

export interface IOrder {
  _id: mongoose.Types.ObjectId;
  orderNumber: string;
  checkoutIntentKey: string;
  userId: mongoose.Types.ObjectId;
  reservationId: mongoose.Types.ObjectId | null;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfilmentStatus: FulfilmentStatus;
  currency: "INR";
  items: IOrderLineSnapshot[];
  mrpTotalPaise: number;
  saleSavingsPaise: number;
  subtotalPaise: number;
  discountPaise: number;
  couponCode: string | null;
  deliveryFeePaise: number;
  taxableTotalPaise: number;
  cgstTotalPaise: number;
  sgstTotalPaise: number;
  igstTotalPaise: number;
  totalTaxPaise: number;
  grandTotalPaise: number;
  shippingAddressSnapshot: IAddressSnapshot;
  sellerSnapshot: ISellerSnapshot;
  isAdultConfirmed: boolean;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  invoiceNumber: string | null;
  shipment: IOrderShipment;
  paidAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  returnRequestedAt: Date | null;
  returnReason: string | null;
  refundedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const OrderLineSnapshotSchema = new Schema<IOrderLineSnapshot>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    variantId: { type: Schema.Types.ObjectId, ref: "Variant", required: true },
    sku: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    variantLabel: { type: String, required: true, trim: true },
    hsnCode: { type: String, default: "", trim: true },
    gstPercent: { type: Number, required: true, min: 0, max: 28 },
    batchNumbers: { type: [String], default: [] },
    unitMrpPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    unitPricePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    qty: { type: Number, required: true, min: 1, validate: Number.isInteger },
    lineSubtotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    lineDiscountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    taxablePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    cgstPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    sgstPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    igstPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    totalTaxPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    lineTotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  },
  { _id: false }
);

const AddressSnapshotSchema = new Schema<IAddressSnapshot>(
  {
    recipient: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    addressLine1: { type: String, required: true, trim: true },
    addressLine2: { type: String, default: "", trim: true },
    landmark: { type: String, default: "", trim: true },
    pincode: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    country: { type: String, required: true, default: "India", trim: true },
  },
  { _id: false }
);

const SellerSnapshotSchema = new Schema<ISellerSnapshot>(
  {
    legalName: { type: String, default: "[Pending client]", trim: true },
    state: { type: String, default: "", trim: true },
    gstin: { type: String, default: "[Pending client]", trim: true },
  },
  { _id: false }
);

const OrderShipmentSchema = new Schema<IOrderShipment>(
  {
    provider: { type: String, default: null },
    awb: { type: String, default: null },
    trackingUrl: { type: String, default: null },
    status: { type: String, default: null },
  },
  { _id: false }
);

const OrderSchema = new Schema<IOrder>(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    checkoutIntentKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    reservationId: {
      type: Schema.Types.ObjectId,
      ref: "InventoryReservation",
      default: null,
    },
    orderStatus: {
      type: String,
      enum: ORDER_STATUSES,
      default: "awaiting_payment",
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "pending",
      required: true,
    },
    fulfilmentStatus: {
      type: String,
      enum: FULFILMENT_STATUSES,
      default: "unfulfilled",
      required: true,
    },
    currency: {
      type: String,
      enum: ["INR"],
      default: "INR",
      required: true,
    },
    items: {
      type: [OrderLineSnapshotSchema],
      required: true,
    },
    mrpTotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    saleSavingsPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    subtotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    discountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    couponCode: { type: String, default: null, trim: true, uppercase: true },
    deliveryFeePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    taxableTotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    cgstTotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    sgstTotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    igstTotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    totalTaxPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    grandTotalPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    shippingAddressSnapshot: { type: AddressSnapshotSchema, required: true },
    sellerSnapshot: { type: SellerSnapshotSchema, required: true },
    isAdultConfirmed: { type: Boolean, required: true },
    razorpayOrderId: { type: String, default: null, trim: true },
    razorpayPaymentId: { type: String, default: null, trim: true },
    invoiceNumber: { type: String, default: null, trim: true },
    shipment: { type: OrderShipmentSchema, default: () => ({}) },
    paidAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, default: null, trim: true },
    returnRequestedAt: { type: Date, default: null },
    returnReason: { type: String, default: null, trim: true },
    refundedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

OrderSchema.index({ razorpayOrderId: 1 }, { unique: true, sparse: true });
OrderSchema.index({ invoiceNumber: 1 }, { unique: true, sparse: true });
OrderSchema.index({ userId: 1, createdAt: -1 });
OrderSchema.index({ orderStatus: 1, paymentStatus: 1, createdAt: -1 });

export const Order: Model<IOrder> =
  (mongoose.models.Order as Model<IOrder> | undefined) ??
  mongoose.model<IOrder>("Order", OrderSchema);
