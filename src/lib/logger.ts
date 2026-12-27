import pino, { type DestinationStream, type Logger, type LoggerOptions } from "pino";

/**
 * Mandatory redaction paths enforced across all server & worker logs.
 * Rules (DPDP / CERT-In / Security):
 *  - Never log secrets, passwords, tokens, authorization headers, cookies, or API keys.
 *  - Never log email bodies or PII (raw emails, phone numbers, addresses, pincodes).
 *  - Never log raw payment payloads or product names.
 */
export const LOGGER_REDACT_PATHS: string[] = [
  "password",
  "token",
  "idToken",
  "jwt",
  "secret",
  "apiKey",
  "authorization",
  "cookie",
  "x-api-key",
  "x-razorpay-signature",
  "headers.authorization",
  "headers.cookie",
  "headers[\"x-api-key\"]",
  "headers[\"x-razorpay-signature\"]",
  "email",
  "customerEmail",
  "recipient",
  "to",
  "phone",
  "customerPhone",
  "address",
  "addressLine1",
  "addressLine2",
  "shippingAddress",
  "shippingAddressSnapshot",
  "pincode",
  "paymentPayload",
  "payload",
  "card",
  "upi",
  "vpa",
  "body",
  "text",
  "html",
  "emailBody",
  "productName",
  "productNames",
  "title",
  "*.password",
  "*.token",
  "*.idToken",
  "*.secret",
  "*.authorization",
  "*.cookie",
  "*.email",
  "*.customerEmail",
  "*.phone",
  "*.customerPhone",
  "*.address",
  "*.addressLine1",
  "*.emailBody",
  "*.paymentPayload",
  "*.productName",
  "*.productNames",
];

export function createRedactedLogger(
  options?: LoggerOptions,
  stream?: DestinationStream
): Logger {
  const baseOptions: LoggerOptions = {
    level:
      process.env.LOG_LEVEL?.trim() ||
      (process.env.NODE_ENV === "test" ? "silent" : "info"),
    base: {
      service: "dr-nambiar-ecommerce",
    },
    redact: {
      paths: LOGGER_REDACT_PATHS,
      censor: "[REDACTED]",
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    ...options,
  };
  return stream ? pino(baseOptions, stream) : pino(baseOptions);
}

/**
 * Shared structured JSON logger for Next.js server routes and BullMQ workers.
 */
export const logger = createRedactedLogger();

export interface RequestLogFields {
  requestId: string;
  route: string;
  method: string;
  statusCode: number;
  durationMs: number;
  errorCode?: string;
  errorMessage?: string;
}

/**
 * Records a structured API request/response metric log entry without PII or payloads.
 */
export function logApiRequest(fields: RequestLogFields): void {
  const payload = {
    event: "api_request",
    requestId: fields.requestId,
    route: fields.route,
    method: fields.method,
    statusCode: fields.statusCode,
    durationMs: Math.round(fields.durationMs),
    ...(fields.errorCode ? { errorCode: fields.errorCode } : {}),
    ...(fields.errorMessage ? { errorMessage: fields.errorMessage.slice(0, 200) } : {}),
  };

  if (fields.statusCode >= 500) {
    logger.error(payload, "API request failed");
  } else if (fields.statusCode >= 400) {
    logger.warn(payload, "API request rejected");
  } else {
    logger.info(payload, "API request completed");
  }
}

/**
 * Measures API execution duration and logs structured metadata with request correlation ID.
 */
export async function withRequestLogging<T extends Response>(params: {
  requestId: string;
  route: string;
  method: string;
  handler: () => Promise<T>;
}): Promise<T> {
  const startedAt = performance.now();
  try {
    const response = await params.handler();
    logApiRequest({
      requestId: params.requestId,
      route: params.route,
      method: params.method,
      statusCode: response.status,
      durationMs: performance.now() - startedAt,
    });
    return response;
  } catch (err: unknown) {
    logApiRequest({
      requestId: params.requestId,
      route: params.route,
      method: params.method,
      statusCode: 500,
      durationMs: performance.now() - startedAt,
      errorCode: err instanceof Error ? err.name : "UNKNOWN_ERROR",
      errorMessage: err instanceof Error ? err.message : "Unhandled error",
    });
    throw err;
  }
}
