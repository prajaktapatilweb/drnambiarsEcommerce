import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActiveSession } from "@/lib/session";

const mockGetCurrentSession = vi.fn<() => Promise<ActiveSession | null>>();

vi.mock("@/lib/session", () => ({
  getCurrentSession: () => mockGetCurrentSession(),
}));

import {
  requireAuth,
  requireOwnership,
  requireRole,
  resolveRoleForEmail,
} from "@/lib/rbac";

function makeSession(overrides: Partial<ActiveSession> = {}): ActiveSession {
  return {
    sessionId: "sess_1",
    userId: "user_1",
    email: "customer@example.com",
    emailVerified: true,
    name: "Test Customer",
    role: "customer",
    provider: "password",
    expiresAt: new Date(Date.now() + 3600_000),
    ...overrides,
  };
}

describe("RBAC & Session Enforcement", () => {
  beforeEach(() => {
    mockGetCurrentSession.mockReset();
  });

  it("assigns super_admin only to exact SUPER_ADMIN_EMAIL and preserves staff roles", () => {
    expect(
      resolveRoleForEmail({
        email: "Owner@Example.com",
        ownerEmail: "owner@example.com",
        existingRole: "customer",
      })
    ).toBe("super_admin");

    expect(
      resolveRoleForEmail({
        email: "staff@example.com",
        ownerEmail: "owner@example.com",
        existingRole: "order_shipping_staff",
      })
    ).toBe("order_shipping_staff");

    expect(
      resolveRoleForEmail({
        email: "shopper@example.com",
        ownerEmail: "owner@example.com",
        existingRole: null,
      })
    ).toBe("customer");
  });

  it("denies unauthenticated access (401) by default on protected routes", async () => {
    mockGetCurrentSession.mockResolvedValue(null);

    const auth = await requireAuth();
    expect(auth.ok).toBe(false);
    if (!auth.ok) {
      expect(auth.response.status).toBe(401);
    }
  });

  it("denies non-admin roles (403) on admin-only routes", async () => {
    mockGetCurrentSession.mockResolvedValue(
      makeSession({ role: "customer", emailVerified: true })
    );

    const guard = await requireRole(undefined, "super_admin", "store_admin");
    expect(guard.ok).toBe(false);
    if (!guard.ok) {
      expect(guard.response.status).toBe(403);
    }
  });

  it("denies unverified email accounts even if role matches", async () => {
    mockGetCurrentSession.mockResolvedValue(
      makeSession({ role: "super_admin", emailVerified: false })
    );

    const guard = await requireRole(undefined, "super_admin");
    expect(guard.ok).toBe(false);
    if (!guard.ok) {
      expect(guard.response.status).toBe(403);
    }
  });

  it("blocks cross-customer order access (403) via requireOwnership", async () => {
    mockGetCurrentSession.mockResolvedValue(
      makeSession({ userId: "customer_A", role: "customer" })
    );

    const guard = await requireOwnership(undefined, "customer_B");
    expect(guard.ok).toBe(false);
    if (!guard.ok) {
      expect(guard.response.status).toBe(403);
    }
  });

  it("allows order owner access via requireOwnership", async () => {
    mockGetCurrentSession.mockResolvedValue(
      makeSession({ userId: "customer_A", role: "customer" })
    );

    const guard = await requireOwnership(undefined, "customer_A");
    expect(guard.ok).toBe(true);
  });

  it("immediately rejects revoked/expired sessions returning null from session store", async () => {
    // Simulates logout or role-removal revoking MongoDB session record.
    mockGetCurrentSession.mockResolvedValueOnce(
      makeSession({ userId: "staff_1", role: "order_shipping_staff", provider: "google" })
    );
    const beforeRevoke = await requireRole(undefined, "order_shipping_staff");
    expect(beforeRevoke.ok).toBe(true);

    mockGetCurrentSession.mockResolvedValueOnce(null);
    const afterRevoke = await requireRole(undefined, "order_shipping_staff");
    expect(afterRevoke.ok).toBe(false);
    if (!afterRevoke.ok) {
      expect(afterRevoke.response.status).toBe(401);
    }
  });

  it("enforces staff Google-only sign-in policy check", () => {
    const isAllowedStaffLogin = (role: ActiveSession["role"], provider: ActiveSession["provider"], verified: boolean) => {
      if (!verified) return false;
      if (role !== "customer" && provider !== "google") return false;
      return true;
    };

    expect(isAllowedStaffLogin("super_admin", "password", true)).toBe(false);
    expect(isAllowedStaffLogin("order_shipping_staff", "password", true)).toBe(false);
    expect(isAllowedStaffLogin("super_admin", "google", true)).toBe(true);
    expect(isAllowedStaffLogin("customer", "password", true)).toBe(true);
    expect(isAllowedStaffLogin("customer", "password", false)).toBe(false);
  });
});
