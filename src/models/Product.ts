import mongoose, { Schema, type Model } from "mongoose";

export type ProductType = "ayurvedic_medicine" | "food";
export type ProductStatus = "draft" | "approved" | "published";

export interface IIngredient {
  name: string;
  quantity: string;
}

export interface IProductImage {
  path: string;
  alt: string;
  sortOrder: number;
}

export interface IProduct {
  _id: mongoose.Types.ObjectId;
  slug: string;
  sku: string;
  categoryId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  productType: ProductType;
  status: ProductStatus;
  approvedBy: string | null;
  approvedAt: Date | null;
  manufacturer: string;
  licenceNumber: string;
  ingredients: IIngredient[];
  dosage: string;
  warnings: string;
  countryOfOrigin: string;
  hsnCode: string;
  gstPercent: number;
  mrpPaise: number;
  salePricePaise: number | null;
  allowCouponOnSale: boolean;
  images: IProductImage[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const IngredientSchema = new Schema<IIngredient>(
  {
    name: { type: String, required: true, trim: true },
    quantity: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const ProductImageSchema = new Schema<IProductImage>(
  {
    path: { type: String, required: true, trim: true },
    alt: { type: String, required: true, trim: true },
    sortOrder: { type: Number, default: 0 },
  },
  { _id: false }
);

const ProductSchema = new Schema<IProduct>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    sku: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    productType: {
      type: String,
      enum: ["ayurvedic_medicine", "food"],
      required: true,
    },
    status: {
      type: String,
      enum: ["draft", "approved", "published"],
      default: "draft",
      required: true,
    },
    approvedBy: {
      type: String,
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    manufacturer: {
      type: String,
      required: true,
      trim: true,
    },
    licenceNumber: {
      type: String,
      default: "",
      trim: true,
    },
    ingredients: {
      type: [IngredientSchema],
      default: [],
    },
    dosage: {
      type: String,
      default: "",
      trim: true,
    },
    warnings: {
      type: String,
      default: "",
      trim: true,
    },
    countryOfOrigin: {
      type: String,
      required: true,
      default: "India",
      trim: true,
    },
    hsnCode: {
      type: String,
      default: "",
      trim: true,
    },
    gstPercent: {
      type: Number,
      required: true,
      min: 0,
      max: 28,
      default: 0,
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
    allowCouponOnSale: {
      type: Boolean,
      default: false,
      required: true,
    },
    images: {
      type: [ProductImageSchema],
      default: [],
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

ProductSchema.index({ status: 1, categoryId: 1 });
ProductSchema.index({ name: "text", sku: "text" });

export const Product: Model<IProduct> =
  (mongoose.models.Product as Model<IProduct> | undefined) ??
  mongoose.model<IProduct>("Product", ProductSchema);
