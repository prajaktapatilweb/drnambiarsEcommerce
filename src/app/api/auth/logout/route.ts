import { NextRequest } from "next/server";
import { apiJson, createRequestId, handleRouteError } from "@/lib/api-error";
import { verifyCsrfOrigin } from "@/lib/csrf";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  SESSION_COOKIE_NAME,
  getClearSessionCookieConfig,
  revokeSessionById,
  verifySessionJwt,
} from "@/lib/session";

export async function POST(req: NextRequest) {
  const requestId = createRequestId(req);

  const rateLimitRes = await enforceRateLimit(req, "auth", requestId);
  if (rateLimitRes) return rateLimitRes;

  const csrfError = verifyCsrfOrigin(req, requestId);
  if (csrfError) return csrfError;

  try {
    const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (rawToken) {
      const verified = await verifySessionJwt(rawToken);
      if (verified) {
        await revokeSessionById(verified.sessionId, "logout");
      }
    }

    const clearCookie = getClearSessionCookieConfig();
    const response = apiJson({ ok: true });
    response.cookies.set(clearCookie.name, clearCookie.value, clearCookie.options);
    return response;
  } catch (error: unknown) {
    return handleRouteError(error, requestId);
  }
}
