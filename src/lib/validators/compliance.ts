import { z } from "zod";

export const COMPLAINT_CATEGORIES = [
  "order_issue",
  "delivery_issue",
  "payment_refund",
  "product_quality",
  "privacy_data_request",
  "other",
] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const ANALYTICS_CONSENT_VERSION = "2026-draft-v1";
export const ANALYTICS_CONSENT_COOKIE = "dn_analytics_consent";

export const analyticsConsentSchema = z
  .object({
    granted: z.boolean(),
    policyVersion: z.string().trim().max(32).optional(),
  })
  .strict();

export type AnalyticsConsentInput = z.infer<typeof analyticsConsentSchema>;

export const complaintSubmissionSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Enter your full name.")
      .max(120, "Name must be 120 characters or fewer."),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(180, "Email address is too long.")
      .transform((val) => val.toLowerCase()),
    phone: z
      .string()
      .trim()
      .regex(
        /^[0-9+\-\s()]{8,20}$/,
        "Enter a valid phone number (8 to 20 digits)."
      ),
    orderNumber: z
      .string()
      .trim()
      .max(60, "Order number must be 60 characters or fewer.")
      .optional()
      .transform((val) => (val && val.length > 0 ? val : undefined)),
    category: z.enum(COMPLAINT_CATEGORIES, {
      errorMap: () => ({ message: "Select a valid complaint category." }),
    }),
    message: z
      .string()
      .trim()
      .min(10, "Please describe your issue in at least 10 characters.")
      .max(2500, "Message must be 2,500 characters or fewer."),
  })
  .strict();

export type ComplaintSubmissionInput = z.infer<typeof complaintSubmissionSchema>;
