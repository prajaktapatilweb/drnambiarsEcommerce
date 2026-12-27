import type { NextRequest } from "next/server";
import { apiError } from "./api-error";
import type { NextResponse } from "next/server";

/**
 * Temporary Phase 2B development guard stub.
 * Fails closed in production so unauthenticated admin routes can never be exposed.
 *
 * // TODO(Phase 3): enforce RBAC on all admin routes (Firebase Auth + revocable HS256 JWT/MongoDB session + deny-by-default capability check).
 */
export function requireAdminDevStub(req: NextRequest): {
  ok: true;
  actor: string;
} | {
  ok: false;
  response: NextResponse;
} {
  // TODO(Phase 3): enforce RBAC on all admin routes
  void req;
  if (process.env.NODE_ENV === "production") {
    return {
      ok: false,
      response: apiError(
        "FORBIDDEN",
        "Admin routes require Phase 3 RBAC authentication in production.",
        403
      ),
    };
  }

  return {
    ok: true,
    actor: "dev-admin-stub",
  };
}
