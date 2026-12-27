import { z } from "zod";

export const ASSIGNABLE_STAFF_ROLES = [
  "store_admin",
  "catalog_manager",
  "order_shipping_staff",
  "finance_refund_staff",
  "support_staff",
] as const;

export type AssignableStaffRole = (typeof ASSIGNABLE_STAFF_ROLES)[number];

export const assignStaffRoleSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Provide a valid email address.")
      .transform((val) => val.toLowerCase()),
    role: z.enum(ASSIGNABLE_STAFF_ROLES),
  })
  .strict();

export const updateStaffRoleSchema = z
  .object({
    role: z.enum(ASSIGNABLE_STAFF_ROLES).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => data.role !== undefined || data.isActive !== undefined,
    { message: "Provide at least role or isActive to update." }
  );
