import { z } from "zod";

const objectIdStringSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Must be a valid 24-character hex ID");

export const createCheckoutOrderSchema = z
  .object({
    checkoutIntentKey: z
      .string()
      .trim()
      .min(16, "checkoutIntentKey must be at least 16 characters")
      .max(128, "checkoutIntentKey is too long")
      .regex(/^[a-zA-Z0-9_-]+$/, "Invalid checkoutIntentKey characters"),
    addressId: objectIdStringSchema,
    isAdultConfirmed: z.literal(true, {
      errorMap: () => ({
        message: "You must confirm that you are 18 years or older to place an order.",
      }),
    }),
  })
  .strict();

export const verifyRazorpayPaymentSchema = z
  .object({
    razorpay_order_id: z.string().trim().min(4).max(128),
    razorpay_payment_id: z.string().trim().min(4).max(128),
    razorpay_signature: z.string().trim().min(16).max(256),
  })
  .strict();

export const razorpayWebhookPayloadSchema = z.object({
  event: z.string().trim().min(1),
  created_at: z.number().int().optional(),
  account_id: z.string().optional(),
  payload: z.record(z.unknown()).default({}),
});

export type CreateCheckoutOrderInput = z.infer<typeof createCheckoutOrderSchema>;
export type VerifyRazorpayPaymentInput = z.infer<typeof verifyRazorpayPaymentSchema>;
