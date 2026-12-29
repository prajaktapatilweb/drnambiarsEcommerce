import { createHash } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { RateLimiterRedis } from "rate-limiter-flexible";
import { apiError } from "./api-error";
import { getValkeyClient } from "./valkey";

export type RateLimitBucket = "auth" | "search" | "admin" | "complaint";

interface BucketConfig {
  keyPrefix: string;
  points: number;
  duration: number;
  blockDuration: number;
}

const BUCKET_CONFIGS: Record<RateLimitBucket, BucketConfig> = {
  auth: {
    keyPrefix: "rl:auth",
    points: 10,
    duration: 60, // 10 requests / minute per IP
    blockDuration: 60,
  },
  search: {
    keyPrefix: "rl:search",
    points: 60,
    duration: 60, // 60 requests / minute per IP
    blockDuration: 30,
  },
  admin: {
    keyPrefix: "rl:admin",
    points: 120,
    duration: 60, // 120 requests / minute per IP
    blockDuration: 30,
  },
  complaint: {
    keyPrefix: "rl:complaint",
    points: 5,
    duration: 600, // 5 submissions / 10 minutes per IP
    blockDuration: 600,
  },
};

const limiterCache = new Map<RateLimitBucket, RateLimiterRedis>();

const RATE_LIMIT_TIMEOUT_MS = 1_000;
const VALKEY_FAILURE_COOLDOWN_MS = 30_000;

let valkeyUnreachableUntilMs = 0;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Rate limit backend timeout"));
    }, timeoutMs);
    if (typeof timer.unref === "function") {
      timer.unref();
    }
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  const rawIp =
    forwarded?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown";
  // Hash client IP so raw IPs are not stored in Valkey keys.
  return createHash("sha256").update(rawIp).digest("hex").slice(0, 32);
}

function getLimiter(bucket: RateLimitBucket): RateLimiterRedis | null {
  const existing = limiterCache.get(bucket);
  if (existing) {
    return existing;
  }

  try {
    const client = getValkeyClient();
    const cfg = BUCKET_CONFIGS[bucket];
    const limiter = new RateLimiterRedis({
      storeClient: client,
      keyPrefix: cfg.keyPrefix,
      points: cfg.points,
      duration: cfg.duration,
      blockDuration: cfg.blockDuration,
      inMemoryBlockOnConsumed: cfg.points + 1,
      inMemoryBlockDuration: cfg.blockDuration,
    });
    limiterCache.set(bucket, limiter);
    return limiter;
  } catch {
    return null;
  }
}

/**
 * Enforces Valkey-backed rate limiting using `rate-limiter-flexible`.
 * Returns a `429` NextResponse when exceeded, or `null` to allow the request.
 * Fails safely (does not crash or leak stack traces) if Valkey is unreachable.
 */
export async function enforceRateLimit(
  req: NextRequest,
  bucket: RateLimitBucket,
  requestId: string
): Promise<NextResponse | null> {
  if (Date.now() < valkeyUnreachableUntilMs) {
    return null;
  }

  const limiter = getLimiter(bucket);
  if (!limiter) {
    return null;
  }

  const key = getClientKey(req);
  try {
    await withTimeout(limiter.consume(key, 1), RATE_LIMIT_TIMEOUT_MS);
    return null;
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "msBeforeNext" in err &&
      typeof (err as { msBeforeNext?: unknown }).msBeforeNext === "number"
    ) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((err as { msBeforeNext: number }).msBeforeNext / 1000)
      );
      const res = apiError(
        "TOO_MANY_REQUESTS",
        "Too many requests. Please try again shortly.",
        429,
        requestId
      );
      res.headers.set("Retry-After", String(retryAfterSeconds));
      return res;
    }

    // Valkey connectivity error or timeout — back off briefly and fail open safely without leaking internal details.
    valkeyUnreachableUntilMs = Date.now() + VALKEY_FAILURE_COOLDOWN_MS;
    return null;
  }
}
