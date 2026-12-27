import { z } from "zod";

export const orderReasonSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, "Please provide a brief reason (at least 5 characters).")
      .max(500, "Reason must be 500 characters or fewer."),
  })
  .strict();

export const adminResendEmailSchema = z
  .object({
    emailType: z.enum([
      "order_confirmation",
      "order_shipped",
      "order_delivered",
    ]),
  })
  .strict();

export const adminOrdersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    q: z.string().trim().max(100).optional(),
    status: z
      .enum([
        "all",
        "awaiting_payment",
        "paid",
        "packed",
        "shipped",
        "out_for_delivery",
        "delivered",
        "cancelled",
        "returned",
        "refunded",
      ])
      .default("all"),
  })
  .strict();

export const customerOrdersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(15),
  })
  .strict();

export const returnRequestInputSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, "Please provide a brief reason (at least 5 characters).")
      .max(1000, "Reason must be 1000 characters or fewer."),
    evidence: z
      .array(z.string().trim().min(1).max(500))
      .max(5)
      .optional(),
  })
  .strict();

export const adminReturnActionSchema = z
  .object({
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export const adminReturnInspectSchema = z
  .object({
    outcome: z.enum(["inspected_restocked", "inspected_damaged"]),
    inspectionNotes: z
      .string()
      .trim()
      .min(3, "Inspection notes are required.")
      .max(500),
  })
  .strict();

export const adminRefundInputSchema = z
  .object({
    operationId: z
      .string()
      .trim()
      .min(8, "operationId must be at least 8 characters.")
      .max(128, "operationId must be 128 characters or fewer."),
    amountPaise: z
      .number()
      .int("amountPaise must be an integer")
      .positive("amountPaise must be greater than zero"),
    reason: z
      .string()
      .trim()
      .min(5, "Please provide a refund reason.")
      .max(500),
    returnRequestId: z.string().trim().optional(),
  })
  .strict();
