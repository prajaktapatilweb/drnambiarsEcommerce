import { z } from "zod";

export const PRIVACY_NOTICE_VERSION = "2026-draft-v1";

export const createSessionSchema = z
  .object({
    idToken: z
      .string()
      .min(10, "A valid Firebase ID token is required.")
      .max(10000, "Firebase ID token is too large."),
    isAdultConfirmed: z.boolean().optional(),
    privacyNoticeAccepted: z.boolean().optional(),
    privacyNoticeVersion: z.string().trim().max(32).optional(),
  })
  .strict();

export type CreateSessionInput = z.infer<typeof createSessionSchema>;

export const loginFormSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address."),
    password: z.string().min(1, "Enter your password."),
  })
  .strict();

export const registerFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Enter your full name.")
      .max(120, "Name must be 120 characters or fewer."),
    email: z.string().trim().email("Enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password is too long."),
    confirmPassword: z.string().min(1, "Confirm your password."),
    isAdultConfirmed: z.literal(true, {
      errorMap: () => ({
        message: "You must confirm that you are 18 years or older.",
      }),
    }),
    privacyNoticeAccepted: z.literal(true, {
      errorMap: () => ({
        message: "Please acknowledge the privacy notice to create an account.",
      }),
    }),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });
