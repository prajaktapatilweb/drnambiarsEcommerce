import { z } from "zod";
import { MAX_CART_ITEMS, MAX_CART_LINE_QTY } from "@/models/Cart";
import { RESERVATION_STATUSES } from "@/models/InventoryReservation";
import { INDIAN_STATES } from "@/lib/indian-states";

const objectIdStringSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Must be a valid 24-character hex ID");

const indianPhoneSchema = z
  .string()
  .trim()
  .regex(
    /^(?:\+91[\s-]?)?[6-9]\d{9}$/,
    "Enter a valid 10-digit Indian mobile number"
  )
  .transform((val) => {
    const digits = val.replace(/\D/g, "");
    return digits.length === 12 && digits.startsWith("91")
      ? `+91${digits.slice(2)}`
      : `+91${digits}`;
  });

export const cartItemInputSchema = z
  .object({
    productId: objectIdStringSchema,
    variantId: objectIdStringSchema,
    qty: z.number().int().min(1).max(MAX_CART_LINE_QTY),
  })
  .strict();

export const cartUpdateItemSchema = z
  .object({
    action: z.enum(["add", "set", "remove"]),
    productId: objectIdStringSchema,
    variantId: objectIdStringSchema,
    qty: z.number().int().min(0).max(MAX_CART_LINE_QTY).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.action === "add") {
      if (typeof data.qty !== "number" || data.qty < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["qty"],
          message: "qty must be at least 1 when adding to cart",
        });
      }
    }
    if (data.action === "set") {
      if (typeof data.qty !== "number" || data.qty < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["qty"],
          message: "qty is required when setting quantity",
        });
      }
    }
  });

export const cartMergeSchema = z
  .object({
    items: z.array(cartItemInputSchema).max(MAX_CART_ITEMS),
  })
  .strict();

export const cartCouponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .max(40)
      .transform((val) => val.toUpperCase())
      .nullable(),
  })
  .strict();

export const addressCreateSchema = z
  .object({
    recipient: z.string().trim().min(2).max(120),
    phone: indianPhoneSchema,
    addressLine1: z.string().trim().min(5).max(200),
    addressLine2: z.string().trim().max(200).optional().default(""),
    landmark: z.string().trim().max(120).optional().default(""),
    pincode: z
      .string()
      .trim()
      .regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit Indian pincode"),
    city: z.string().trim().min(2).max(100),
    state: z.enum(INDIAN_STATES, {
      errorMap: () => ({ message: "Select a valid Indian state or union territory" }),
    }),
    country: z.literal("India").optional().default("India"),
    label: z.string().trim().min(1).max(40).optional().default("Home"),
    isDefault: z.boolean().optional().default(false),
  })
  .strict();

export const addressUpdateSchema = z
  .object({
    recipient: z.string().trim().min(2).max(120).optional(),
    phone: indianPhoneSchema.optional(),
    addressLine1: z.string().trim().min(5).max(200).optional(),
    addressLine2: z.string().trim().max(200).optional(),
    landmark: z.string().trim().max(120).optional(),
    pincode: z
      .string()
      .trim()
      .regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit Indian pincode")
      .optional(),
    city: z.string().trim().min(2).max(100).optional(),
    state: z
      .enum(INDIAN_STATES, {
        errorMap: () => ({ message: "Select a valid Indian state or union territory" }),
      })
      .optional(),
    country: z.literal("India").optional(),
    label: z.string().trim().min(1).max(40).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Provide at least one field to update",
  });

export const inventoryReservationItemSchema = z
  .object({
    productId: objectIdStringSchema,
    variantId: objectIdStringSchema,
    batchId: objectIdStringSchema,
    qty: z.number().int().min(1),
  })
  .strict();

export const inventoryReservationCreateSchema = z
  .object({
    checkoutId: z.string().trim().min(8).max(128),
    userId: objectIdStringSchema,
    items: z.array(inventoryReservationItemSchema).min(1).max(MAX_CART_ITEMS),
    status: z.enum(RESERVATION_STATUSES).optional().default("active"),
    expiresAt: z.coerce.date(),
  })
  .strict();

export const checkoutPreviewQuerySchema = z
  .object({
    addressId: objectIdStringSchema.optional(),
    state: z.enum(INDIAN_STATES).optional(),
    pincode: z
      .string()
      .trim()
      .regex(/^[1-9]\d{5}$/)
      .optional(),
  })
  .strict();

export type CartItemInput = z.infer<typeof cartItemInputSchema>;
export type CartUpdateItemInput = z.infer<typeof cartUpdateItemSchema>;
export type CartMergeInput = z.infer<typeof cartMergeSchema>;
export type AddressCreateInput = z.infer<typeof addressCreateSchema>;
export type AddressUpdateInput = z.infer<typeof addressUpdateSchema>;
