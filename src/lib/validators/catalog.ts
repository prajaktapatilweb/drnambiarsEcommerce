import { z } from "zod";

const objectIdRegex = /^[a-f0-9]{24}$/i;
const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const skuRegex = /^[A-Z0-9][A-Z0-9-_]{1,39}$/;

export const objectIdSchema = z.string().regex(objectIdRegex, "Invalid ObjectId format");

export const paiseSchema = z
  .number()
  .int("Amount must be integer paise")
  .min(0, "Amount cannot be negative");

const isoDateSchema = z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/));

// ---------------- Category ----------------
export const createCategorySchema = z
  .object({
    slug: z.string().trim().toLowerCase().regex(slugRegex, "Invalid slug format").max(100),
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(500).optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateCategorySchema = createCategorySchema.partial().strict();

// ---------------- Product ----------------
export const ingredientSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    quantity: z.string().trim().min(1).max(60),
  })
  .strict();

export const createProductSchema = z
  .object({
    slug: z.string().trim().toLowerCase().regex(slugRegex, "Invalid slug format").max(140),
    sku: z.string().trim().toUpperCase().regex(skuRegex, "Invalid SKU format"),
    categoryId: objectIdSchema,
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(4000).optional(),
    productType: z.enum(["ayurvedic_medicine", "food"]),
    manufacturer: z.string().trim().min(2).max(160),
    licenceNumber: z.string().trim().max(100).optional(),
    ingredients: z.array(ingredientSchema).max(100).optional(),
    dosage: z.string().trim().max(1000).optional(),
    warnings: z.string().trim().max(1500).optional(),
    countryOfOrigin: z.string().trim().min(2).max(80).default("India"),
    hsnCode: z.string().trim().max(20).optional(),
    gstPercent: z.number().min(0).max(28),
    mrpPaise: paiseSchema,
    salePricePaise: paiseSchema.nullable().optional(),
    allowCouponOnSale: z.boolean().default(false),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.salePricePaise === undefined ||
      data.salePricePaise === null ||
      data.salePricePaise <= data.mrpPaise,
    { message: "salePricePaise cannot exceed mrpPaise", path: ["salePricePaise"] }
  );

export const updateProductSchema = z
  .object({
    slug: z.string().trim().toLowerCase().regex(slugRegex, "Invalid slug format").max(140).optional(),
    sku: z.string().trim().toUpperCase().regex(skuRegex, "Invalid SKU format").optional(),
    categoryId: objectIdSchema.optional(),
    name: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(4000).optional(),
    productType: z.enum(["ayurvedic_medicine", "food"]).optional(),
    manufacturer: z.string().trim().min(2).max(160).optional(),
    licenceNumber: z.string().trim().max(100).optional(),
    ingredients: z.array(ingredientSchema).max(100).optional(),
    dosage: z.string().trim().max(1000).optional(),
    warnings: z.string().trim().max(1500).optional(),
    countryOfOrigin: z.string().trim().min(2).max(80).optional(),
    hsnCode: z.string().trim().max(20).optional(),
    gstPercent: z.number().min(0).max(28).optional(),
    mrpPaise: paiseSchema.optional(),
    salePricePaise: paiseSchema.nullable().optional(),
    allowCouponOnSale: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const approveProductSchema = z
  .object({
    approvedBy: z.string().trim().min(2).max(120),
  })
  .strict();

export const publishProductSchema = z
  .object({
    action: z.enum(["publish", "unpublish"]),
  })
  .strict();

// ---------------- Variant ----------------
export const createVariantSchema = z
  .object({
    productId: objectIdSchema,
    sku: z.string().trim().toUpperCase().regex(skuRegex, "Invalid SKU format"),
    label: z.string().trim().min(1).max(80),
    mrpPaise: paiseSchema,
    salePricePaise: paiseSchema.nullable().optional(),
    weightGrams: z.number().int().min(0).max(100000),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.salePricePaise === undefined ||
      data.salePricePaise === null ||
      data.salePricePaise <= data.mrpPaise,
    { message: "salePricePaise cannot exceed mrpPaise", path: ["salePricePaise"] }
  );

export const updateVariantSchema = z
  .object({
    sku: z.string().trim().toUpperCase().regex(skuRegex, "Invalid SKU format").optional(),
    label: z.string().trim().min(1).max(80).optional(),
    mrpPaise: paiseSchema.optional(),
    salePricePaise: paiseSchema.nullable().optional(),
    weightGrams: z.number().int().min(0).max(100000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

// ---------------- Batch ----------------
export const createBatchSchema = z
  .object({
    productId: objectIdSchema,
    variantId: objectIdSchema,
    batchNumber: z.string().trim().toUpperCase().min(1).max(60),
    mfgDate: isoDateSchema,
    expiryDate: isoDateSchema,
    stockQty: z.number().int().min(0).max(1000000),
    lowStockThreshold: z.number().int().min(0).max(100000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => new Date(data.expiryDate).getTime() > new Date(data.mfgDate).getTime(), {
    message: "expiryDate must be after mfgDate",
    path: ["expiryDate"],
  });

export const updateBatchSchema = z
  .object({
    batchNumber: z.string().trim().toUpperCase().min(1).max(60).optional(),
    mfgDate: isoDateSchema.optional(),
    expiryDate: isoDateSchema.optional(),
    stockQty: z.number().int().min(0).max(1000000).optional(),
    lowStockThreshold: z.number().int().min(0).max(100000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

// ---------------- Coupon ----------------
export const createCouponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,32}$/, "Coupon code must be 3-32 alphanumeric chars"),
    type: z.enum(["flat_paise", "percent"]),
    value: z.number().int().min(1),
    minOrderPaise: paiseSchema.default(0),
    maxDiscountPaise: paiseSchema.nullable().optional(),
    startsAt: isoDateSchema,
    endsAt: isoDateSchema,
    usageLimit: z.number().int().min(1).nullable().optional(),
    perUserLimit: z.number().int().min(1).max(100).default(1),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => data.type !== "percent" || data.value <= 100, {
    message: "Percent coupon value cannot exceed 100",
    path: ["value"],
  })
  .refine((data) => new Date(data.endsAt).getTime() > new Date(data.startsAt).getTime(), {
    message: "endsAt must be after startsAt",
    path: ["endsAt"],
  });

export const updateCouponSchema = z
  .object({
    type: z.enum(["flat_paise", "percent"]).optional(),
    value: z.number().int().min(1).optional(),
    minOrderPaise: paiseSchema.optional(),
    maxDiscountPaise: paiseSchema.nullable().optional(),
    startsAt: isoDateSchema.optional(),
    endsAt: isoDateSchema.optional(),
    usageLimit: z.number().int().min(1).nullable().optional(),
    perUserLimit: z.number().int().min(1).max(100).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

// ---------------- Delivery Charge ----------------
export const createDeliveryChargeSchema = z
  .object({
    zone: z.string().trim().min(2).max(80),
    state: z.string().trim().max(80).nullable().optional(),
    pincodePrefix: z
      .string()
      .trim()
      .regex(/^\d{1,6}$/, "pincodePrefix must be 1-6 digits")
      .nullable()
      .optional(),
    feePaise: paiseSchema,
    freeAbovePaise: paiseSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateDeliveryChargeSchema = createDeliveryChargeSchema.partial().strict();
