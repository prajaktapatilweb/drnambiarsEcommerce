import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  MONGODB_URI: z
    .string()
    .min(1, "MONGODB_URI is required")
    .refine(
      (val) => val.startsWith("mongodb://") || val.startsWith("mongodb+srv://"),
      "MONGODB_URI must start with mongodb:// or mongodb+srv://"
    ),
  VALKEY_URL: z
    .string()
    .min(1, "VALKEY_URL is required")
    .refine(
      (val) => val.startsWith("redis://") || val.startsWith("rediss://"),
      "VALKEY_URL must start with redis:// or rediss://"
    ),
});

export type ServerInfraEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerInfraEnv | null = null;

/**
 * Validates and caches core infrastructure environment variables (MongoDB & Valkey).
 * Fails fast with field-level errors without ever printing secret values.
 */
export function getServerInfraEnv(): ServerInfraEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = serverEnvSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    MONGODB_URI: process.env.MONGODB_URI,
    VALKEY_URL: process.env.VALKEY_URL,
  });

  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid server environment configuration: ${missing}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

const serverAuthEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  JWT_SECRET: z
    .string()
    .min(32, "JWT_SECRET must be at least 32 characters long"),
  SUPER_ADMIN_EMAIL: z
    .string()
    .trim()
    .email("SUPER_ADMIN_EMAIL must be a valid email address")
    .transform((val) => val.toLowerCase()),
  FIREBASE_PROJECT_ID: z.string().min(1, "FIREBASE_PROJECT_ID is required"),
  FIREBASE_CLIENT_EMAIL: z
    .string()
    .email("FIREBASE_CLIENT_EMAIL must be a valid service account email"),
  FIREBASE_PRIVATE_KEY: z.string().min(1, "FIREBASE_PRIVATE_KEY is required"),
  // Draft defaults pending client confirmation in docs/QUESTIONS.md.
  // Staff/owner sessions use a significantly shorter TTL than customer sessions.
  SESSION_CUSTOMER_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .max(60 * 60 * 24 * 30)
    .default(60 * 60 * 24 * 7), // 7 days
  SESSION_STAFF_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .max(60 * 60 * 24)
    .default(60 * 60 * 4), // 4 hours
});

export type ServerAuthEnv = z.infer<typeof serverAuthEnvSchema>;

let cachedAuthEnv: ServerAuthEnv | null = null;

/**
 * Validates and caches server-only authentication & session environment variables.
 * Never logs or leaks secret values.
 */
export function getServerAuthEnv(): ServerAuthEnv {
  if (cachedAuthEnv) {
    return cachedAuthEnv;
  }

  const parsed = serverAuthEnvSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    JWT_SECRET: process.env.JWT_SECRET,
    SUPER_ADMIN_EMAIL: process.env.SUPER_ADMIN_EMAIL,
    FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
    FIREBASE_CLIENT_EMAIL: process.env.FIREBASE_CLIENT_EMAIL,
    FIREBASE_PRIVATE_KEY: process.env.FIREBASE_PRIVATE_KEY,
    SESSION_CUSTOMER_TTL_SECONDS: process.env.SESSION_CUSTOMER_TTL_SECONDS,
    SESSION_STAFF_TTL_SECONDS: process.env.SESSION_STAFF_TTL_SECONDS,
  });

  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid auth environment configuration: ${missing}`);
  }

  cachedAuthEnv = parsed.data;
  return cachedAuthEnv;
}

const serverRazorpayEnvSchema = z.object({
  RAZORPAY_KEY_ID: z.string().trim().min(1, "RAZORPAY_KEY_ID is required"),
  RAZORPAY_KEY_SECRET: z.string().trim().min(1, "RAZORPAY_KEY_SECRET is required"),
  RAZORPAY_WEBHOOK_SECRET: z
    .string()
    .trim()
    .min(1, "RAZORPAY_WEBHOOK_SECRET is required"),
  CHECKOUT_RESERVATION_TTL_MINUTES: z.coerce
    .number()
    .int()
    .min(5)
    .max(60)
    .default(15),
});

export type ServerRazorpayEnv = z.infer<typeof serverRazorpayEnvSchema>;

let cachedRazorpayEnv: ServerRazorpayEnv | null = null;

/**
 * Validates and caches server-only Razorpay credentials and reservation TTL.
 * Never logs or exposes secret values.
 */
export function getServerRazorpayEnv(): ServerRazorpayEnv {
  if (cachedRazorpayEnv) {
    return cachedRazorpayEnv;
  }

  const parsed = serverRazorpayEnvSchema.safeParse({
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
    CHECKOUT_RESERVATION_TTL_MINUTES: process.env.CHECKOUT_RESERVATION_TTL_MINUTES,
  });

  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid Razorpay environment configuration: ${missing}`);
  }

  cachedRazorpayEnv = parsed.data;
  return cachedRazorpayEnv;
}
