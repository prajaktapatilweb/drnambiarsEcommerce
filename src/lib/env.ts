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
