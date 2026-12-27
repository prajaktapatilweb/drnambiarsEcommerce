import { createHmac, timingSafeEqual } from "node:crypto";
import { getServerRazorpayEnv } from "./env";
import {
  ExternalServiceTimeoutError,
  executeResilientCall,
} from "./resilience";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";
const REQUEST_TIMEOUT_MS = 10_000;

export class RazorpayApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 502, code = "RAZORPAY_ERROR") {
    super(message);
    this.name = "RazorpayApiError";
    this.status = status;
    this.code = code;
  }
}

function constantTimeHexEqual(expectedHex: string, receivedHex: string): boolean {
  const a = Buffer.from(expectedHex.toLowerCase(), "utf8");
  const b = Buffer.from(receivedHex.trim().toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Verifies Razorpay Checkout client callback HMAC-SHA256 signature:
 * HMAC_SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)
 */
export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  signature: string;
}): boolean {
  const { RAZORPAY_KEY_SECRET } = getServerRazorpayEnv();
  const expected = createHmac("sha256", RAZORPAY_KEY_SECRET)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest("hex");
  return constantTimeHexEqual(expected, params.signature);
}

/**
 * Verifies Razorpay webhook HMAC-SHA256 signature against the exact raw request body.
 */
export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
}): boolean {
  if (!params.signatureHeader) return false;
  const { RAZORPAY_WEBHOOK_SECRET } = getServerRazorpayEnv();
  const expected = createHmac("sha256", RAZORPAY_WEBHOOK_SECRET)
    .update(params.rawBody)
    .digest("hex");
  return constantTimeHexEqual(expected, params.signatureHeader);
}

async function razorpayRequest<T>(
  path: string,
  options: {
    method: "GET" | "POST";
    body?: Record<string, unknown>;
  }
): Promise<T> {
  const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = getServerRazorpayEnv();
  const basicAuth = Buffer.from(
    `${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`
  ).toString("base64");

  try {
    return await executeResilientCall<T>(
      {
        name: "razorpay-api",
        timeoutMs: REQUEST_TIMEOUT_MS,
        errorThresholdPercentage: 50,
        resetTimeoutMs: 30_000,
        volumeThreshold: 5,
      },
      async (signal) => {
        const res = await fetch(`${RAZORPAY_API_BASE}${path}`, {
          method: options.method,
          headers: {
            Authorization: `Basic ${basicAuth}`,
            "Content-Type": "application/json",
          },
          body: options.body ? JSON.stringify(options.body) : undefined,
          signal,
          cache: "no-store",
        });

        const json = (await res.json().catch(() => null)) as
          | (T & { error?: { code?: string; description?: string } })
          | null;

        if (!res.ok || !json) {
          const code = json?.error?.code ?? "RAZORPAY_HTTP_ERROR";
          const desc =
            json?.error?.description ?? `Razorpay API returned HTTP ${res.status}`;
          throw new RazorpayApiError(desc, res.status, code);
        }

        return json;
      }
    );
  } catch (error: unknown) {
    if (error instanceof RazorpayApiError) throw error;
    if (error instanceof ExternalServiceTimeoutError) {
      throw new RazorpayApiError(
        "Razorpay API request timed out.",
        504,
        "RAZORPAY_TIMEOUT"
      );
    }
    throw new RazorpayApiError(
      "Unable to reach Razorpay API.",
      502,
      "RAZORPAY_NETWORK_ERROR"
    );
  }
}

export interface RazorpayOrderResponse {
  id: string;
  entity: "order";
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: string;
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  if (!Number.isInteger(params.amountPaise) || params.amountPaise <= 0) {
    throw new Error("Razorpay order amount must be a positive integer in paise.");
  }

  return razorpayRequest<RazorpayOrderResponse>("/orders", {
    method: "POST",
    body: {
      amount: params.amountPaise,
      currency: "INR",
      receipt: params.receipt.slice(0, 40),
      payment_capture: 1,
      notes: params.notes ?? {},
    },
  });
}

export interface RazorpayPaymentResponse {
  id: string;
  entity: "payment";
  amount: number;
  currency: string;
  status: string;
  order_id: string | null;
  captured: boolean;
  error_description?: string | null;
  created_at: number;
}

export async function fetchRazorpayPayment(
  paymentId: string
): Promise<RazorpayPaymentResponse> {
  return razorpayRequest<RazorpayPaymentResponse>(
    `/payments/${encodeURIComponent(paymentId)}`,
    { method: "GET" }
  );
}

export interface RazorpayRefundResponse {
  id: string;
  entity: "refund";
  amount: number;
  currency: string;
  payment_id: string;
  status: string;
  created_at: number;
}

export async function createRazorpayRefund(params: {
  paymentId: string;
  amountPaise: number;
  idempotencyKey: string;
  notes?: Record<string, string>;
}): Promise<RazorpayRefundResponse> {
  if (!Number.isInteger(params.amountPaise) || params.amountPaise <= 0) {
    throw new Error("Refund amount must be a positive integer in paise.");
  }

  return razorpayRequest<RazorpayRefundResponse>(
    `/payments/${encodeURIComponent(params.paymentId)}/refund`,
    {
      method: "POST",
      body: {
        amount: params.amountPaise,
        speed: "normal",
        receipt: params.idempotencyKey.slice(0, 40),
        notes: params.notes ?? {},
      },
    }
  );
}

export interface RazorpayListResponse<T> {
  entity: "collection";
  count: number;
  items: T[];
}

export async function fetchRazorpayPaymentsForWindow(params: {
  fromUnixSeconds: number;
  toUnixSeconds: number;
  count?: number;
  skip?: number;
}): Promise<RazorpayListResponse<RazorpayPaymentResponse>> {
  const qs = new URLSearchParams({
    from: String(Math.trunc(params.fromUnixSeconds)),
    to: String(Math.trunc(params.toUnixSeconds)),
    count: String(Math.min(100, Math.max(1, params.count ?? 100))),
    skip: String(Math.max(0, params.skip ?? 0)),
  });
  return razorpayRequest<RazorpayListResponse<RazorpayPaymentResponse>>(
    `/payments?${qs.toString()}`,
    { method: "GET" }
  );
}

export async function fetchRazorpayRefundsForWindow(params: {
  fromUnixSeconds: number;
  toUnixSeconds: number;
  count?: number;
  skip?: number;
}): Promise<RazorpayListResponse<RazorpayRefundResponse>> {
  const qs = new URLSearchParams({
    from: String(Math.trunc(params.fromUnixSeconds)),
    to: String(Math.trunc(params.toUnixSeconds)),
    count: String(Math.min(100, Math.max(1, params.count ?? 100))),
    skip: String(Math.max(0, params.skip ?? 0)),
  });
  return razorpayRequest<RazorpayListResponse<RazorpayRefundResponse>>(
    `/refunds?${qs.toString()}`,
    { method: "GET" }
  );
}
