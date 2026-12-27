import pino from "pino";

/**
 * Structured JSON logger with strict redaction.
 * Rules:
 *  - Never log secrets, passwords, tokens, authorization headers, or cookies.
 *  - Never log email bodies or raw recipient emails/phone numbers/addresses.
 *  - Never log product names in telemetry or operational logs.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL?.trim() || (process.env.NODE_ENV === "test" ? "silent" : "info"),
  base: {
    service: "dr-nambiar-ecommerce",
  },
  redact: {
    paths: [
      "password",
      "token",
      "idToken",
      "authorization",
      "cookie",
      "headers.authorization",
      "headers.cookie",
      "email",
      "recipient",
      "to",
      "phone",
      "address",
      "body",
      "text",
      "html",
      "emailBody",
      "productName",
      "productNames",
      "*.password",
      "*.token",
      "*.authorization",
      "*.cookie",
      "*.emailBody",
      "*.productName",
    ],
    censor: "[REDACTED]",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});
