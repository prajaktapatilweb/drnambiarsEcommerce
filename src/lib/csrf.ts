import type { NextRequest, NextResponse } from "next/server";
import { apiError } from "./api-error";

function getAllowedOrigins(req: NextRequest): Set<string> {
  const allowed = new Set<string>();

  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto =
    req.headers.get("x-forwarded-proto") ??
    (process.env.NODE_ENV === "production" ? "https" : "http");
  if (host) {
    allowed.add(`${proto}://${host}`);
  }

  return allowed;
}

/**
 * Enforces same-origin CSRF protection for state-changing cookie-authenticated requests.
 * Rejects requests whose Origin (or Referer fallback) does not match the allowed origin.
 */
export function verifyCsrfOrigin(
  req: NextRequest,
  requestId: string
): NextResponse | null {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  const originHeader = req.headers.get("origin");
  const refererHeader = req.headers.get("referer");
  const allowedOrigins = getAllowedOrigins(req);

  let requestOrigin: string | null = null;
  if (originHeader) {
    if (originHeader === "null") {
      return apiError("FORBIDDEN", "Cross-origin request denied.", 403, requestId);
    }
    try {
      requestOrigin = new URL(originHeader).origin;
    } catch {
      return apiError("FORBIDDEN", "Invalid Origin header.", 403, requestId);
    }
  } else if (refererHeader) {
    try {
      requestOrigin = new URL(refererHeader).origin;
    } catch {
      return apiError("FORBIDDEN", "Invalid Referer header.", 403, requestId);
    }
  }

  // Non-browser clients without Origin/Referer cannot carry ambient browser cookies across sites.
  if (!requestOrigin) {
    return null;
  }

  if (!allowedOrigins.has(requestOrigin)) {
    return apiError(
      "FORBIDDEN",
      "Cross-site request blocked by CSRF protection.",
      403,
      requestId
    );
  }

  return null;
}

/**
 * Applies strict same-origin CORS headers if the incoming Origin is allowlisted.
 */
export function applyCorsHeaders(
  req: NextRequest,
  res: NextResponse
): NextResponse {
  const origin = req.headers.get("origin");
  if (!origin) {
    return res;
  }
  const allowed = getAllowedOrigins(req);
  if (allowed.has(origin)) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.set("Vary", "Origin");
    res.headers.set("Access-Control-Allow-Credentials", "true");
    res.headers.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    );
    res.headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, X-Request-Id"
    );
  }
  return res;
}
