import type { NextRequest, NextResponse } from "next/server";
import { apiError, createRequestId } from "./api-error";
import { verifyCsrfOrigin } from "./csrf";
import { enforceRateLimit } from "./rate-limit";
import { getCurrentSession, type ActiveSession } from "./session";
import { isStaffRole, type UserRole } from "@/models/User";

export type GuardResult =
  | { ok: true; session: ActiveSession; requestId: string }
  | { ok: false; response: NextResponse };

export function resolveRoleForEmail(params: {
  email: string;
  ownerEmail: string;
  existingRole?: UserRole | null;
}): UserRole {
  if (params.email.trim().toLowerCase() === params.ownerEmail.trim().toLowerCase()) {
    return "super_admin";
  }
  if (params.existingRole && isStaffRole(params.existingRole)) {
    return params.existingRole;
  }
  return "customer";
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Deny-by-default authentication guard for API routes, server actions, and data functions.
 * Checks CSRF origin for state-changing cookie-authenticated requests when `req` is provided.
 */
export async function requireAuth(req?: NextRequest): Promise<GuardResult> {
  const requestId = createRequestId(req);

  if (req) {
    const rateLimitRes = await enforceRateLimit(req, "admin", requestId);
    if (rateLimitRes) {
      return { ok: false, response: rateLimitRes };
    }

    if (MUTATING_METHODS.has(req.method.toUpperCase())) {
      const csrfError = verifyCsrfOrigin(req, requestId);
      if (csrfError) {
        return { ok: false, response: csrfError };
      }
    }
  }

  let session: ActiveSession | null;
  try {
    session = await getCurrentSession();
  } catch {
    return {
      ok: false,
      response: apiError(
        "UNAUTHORIZED",
        "Authentication is required.",
        401,
        requestId
      ),
    };
  }

  if (!session) {
    return {
      ok: false,
      response: apiError(
        "UNAUTHORIZED",
        "Authentication is required.",
        401,
        requestId
      ),
    };
  }

  return { ok: true, session, requestId };
}

/**
 * Deny-by-default role guard. Verifies active MongoDB session and checks
 * that the authoritative MongoDB role is included in `allowedRoles`.
 */
export async function requireRole(
  req: NextRequest | undefined,
  ...allowedRoles: UserRole[]
): Promise<GuardResult> {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth;
  }

  if (!auth.session.emailVerified || !allowedRoles.includes(auth.session.role)) {
    return {
      ok: false,
      response: apiError(
        "FORBIDDEN",
        "You do not have permission to perform this action.",
        403,
        auth.requestId
      ),
    };
  }

  return auth;
}

/**
 * Verifies the authenticated user owns `resourceUserId`, or holds one of the
 * explicitly permitted override roles (e.g. `super_admin`, `store_admin`).
 */
export async function requireOwnership(
  req: NextRequest | undefined,
  resourceUserId: string,
  ...overrideRoles: UserRole[]
): Promise<GuardResult> {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth;
  }

  const isOwner = auth.session.userId === resourceUserId;
  const hasOverride = overrideRoles.includes(auth.session.role);

  if (!isOwner && !hasOverride) {
    return {
      ok: false,
      response: apiError(
        "FORBIDDEN",
        "You do not have permission to access this resource.",
        403,
        auth.requestId
      ),
    };
  }

  return auth;
}
