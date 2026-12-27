import { z } from "zod";

export const indianPincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9][0-9]{5}$/, "Pincode must be a valid 6-digit Indian pincode.");

export const serviceabilityQuerySchema = z
  .object({
    pincode: indianPincodeSchema,
    weightGrams: z.coerce
      .number()
      .int("weightGrams must be an integer")
      .min(50, "weightGrams must be at least 50g")
      .max(50_000, "weightGrams must be at most 50kg")
      .optional(),
  })
  .strict();

export const createShipmentInputSchema = z
  .object({
    courierCompanyId: z.number().int().positive().optional(),
    weightGrams: z.number().int().min(50).max(50_000).optional(),
    lengthCm: z.number().positive().max(200).optional(),
    breadthCm: z.number().positive().max(200).optional(),
    heightCm: z.number().positive().max(200).optional(),
  })
  .strict();

export const courierWebhookPayloadSchema = z.record(z.string(), z.unknown());
