import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { apiJson, createRequestId, handleRouteError } from "@/lib/api-error";
import { verifyCsrfOrigin } from "@/lib/csrf";
import { connectToDatabase } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getCurrentSession } from "@/lib/session";
import {
  ANALYTICS_CONSENT_COOKIE,
  ANALYTICS_CONSENT_VERSION,
  analyticsConsentSchema,
} from "@/lib/validators/compliance";
import { Consent } from "@/models";

const ANON_ID_COOKIE = "dn_anon_id";

export async function GET(req: NextRequest) {
  const cookieVal = req.cookies.get(ANALYTICS_CONSENT_COOKIE)?.value;
  return apiJson({
    granted: cookieVal === "granted",
    decided: cookieVal === "granted" || cookieVal === "denied",
    policyVersion: ANALYTICS_CONSENT_VERSION,
  });
}

export async function POST(req: NextRequest) {
  const requestId = createRequestId(req);

  const rateLimitRes = await enforceRateLimit(req, "search", requestId);
  if (rateLimitRes) return rateLimitRes;

  const csrfError = verifyCsrfOrigin(req, requestId);
  if (csrfError) return csrfError;

  try {
    const raw: unknown = await req.json();
    const parsed = analyticsConsentSchema.parse(raw);

    let session = null;
    try {
      session = await getCurrentSession();
    } catch {
      session = null;
    }

    const existingAnonId = req.cookies.get(ANON_ID_COOKIE)?.value;
    const anonId = existingAnonId || randomUUID();
    const now = new Date();
    const policyVersion = parsed.policyVersion ?? ANALYTICS_CONSENT_VERSION;

    // Persist consent record when DB is available; cookie remains the immediate browser preference.
    try {
      await connectToDatabase();
      await Consent.create({
        userId: session ? session.userId : null,
        anonId,
        type: "analytics",
        granted: parsed.granted,
        policyVersion,
        createdAt: now,
        withdrawnAt: parsed.granted ? null : now,
      });
    } catch {
      // Do not block consent withdrawal if MongoDB is momentarily unavailable.
    }

    const response = apiJson({
      granted: parsed.granted,
      decided: true,
      policyVersion,
    });

    const isProd = process.env.NODE_ENV === "production";
    const maxAge = 60 * 60 * 24 * 180; // 180 days

    response.cookies.set(
      ANALYTICS_CONSENT_COOKIE,
      parsed.granted ? "granted" : "denied",
      {
        httpOnly: false, // Readable by client-side analytics guard
        secure: isProd,
        sameSite: "lax",
        path: "/",
        maxAge,
      }
    );

    if (!existingAnonId) {
      response.cookies.set(ANON_ID_COOKIE, anonId, {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        path: "/",
        maxAge,
      });
    }

    return response;
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
