import mongoose, { Schema, type Model } from "mongoose";

export const MAX_CART_LINE_QTY = 10;
export const MAX_CART_ITEMS = 25;

export interface ICartItem {
  productId: mongoose.Types.ObjectId;
  variantId: mongoose.Types.ObjectId;
  qty: number;
}

export interface ICart {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  items: ICartItem[];
  couponCode: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const CartItemSchema = new Schema<ICartItem>(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    variantId: {
      type: Schema.Types.ObjectId,
      ref: "Variant",
      required: true,
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_CART_LINE_QTY,
      validate: {
        validator: Number.isInteger,
        message: "qty must be an integer",
      },
    },
  },
  { _id: false }
);

const CartSchema = new Schema<ICart>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    items: {
      type: [CartItemSchema],
      default: [],
      validate: {
        validator: (items: ICartItem[]) => items.length <= MAX_CART_ITEMS,
        message: `Cart cannot contain more than ${MAX_CART_ITEMS} distinct items`,
      },
    },
    couponCode: {
      type: String,
      default: null,
      trim: true,
      uppercase: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const Cart: Model<ICart> =
  (mongoose.models.Cart as Model<ICart> | undefined) ??
  mongoose.model<ICart>("Cart", CartSchema);
