---
name: firebase-jwt-rbac
description: Use when implementing Firebase Authentication, revocable HS256 JWT/MongoDB sessions, deny-by-default RBAC, CSRF/CORS/CSP protections, or privileged audit logging.
---

# Firebase Auth, JWT Sessions & RBAC

Source of truth: [docs/AUTH-RBAC.md](../../../docs/AUTH-RBAC.md), [docs/SECURITY.md](../../../docs/SECURITY.md).

## When to Use
- Implementing sign-in, sign-out, email verification, or session creation/revocation.
- Writing authorization guards for route handlers, server actions, or data-layer functions.
- Configuring CSRF, CORS, CSP, or security headers.
- Recording audit logs for admin/staff/privileged actions.

## Hard Rules
- **Auth methods:**
  - Customers: Firebase Google sign-in **and** email + password **with mandatory email verification**.
  - Owner and staff: **Google sign-in only**, with 2-Step Verification enabled on their Google accounts.
  - Forbidden: phone OTP, email-link login, storing passwords or password hashes in MongoDB.
- **Sessions:** Verify Firebase ID token on the server → create a session record in MongoDB → issue server-side HS256 JWT (`jose`) in a cookie with `HttpOnly`, `Secure`, `SameSite=Lax`.
- **Revocation:** Check MongoDB session record (active, not revoked, not expired) on authenticated requests. Revoke immediately on logout, role change, or staff removal. Use a shorter TTL for staff sessions (exact TTL pending confirmation in `docs/QUESTIONS.md`).
- **RBAC:**
  - Owner email from `.env` → `Super Admin`.
  - `Super Admin` assigns: `Store Admin`, `Catalog Manager`, `Order/Shipping Staff`, `Finance/Refund Staff`, `Support Staff`.
  - All other logins → `Customer`.
  - Roles apply **only to verified email addresses**.
  - **Deny by default.** Check permissions in **every** route handler, server action, and data function. Next.js proxy/middleware is never the sole check.
- **Audit logs:** Record actor, role, action, target entity/ID, timestamp, request ID, and before/after summary (no secrets/PII dump) for all privileged actions.
- **Headers & CSRF:** Enforce CSRF protection for state-changing cookie-authenticated requests, strict CORS (same-origin / explicit allowlist), and strict CSP headers.

## Anti-Patterns
- Checking role only in Next.js middleware or hiding admin buttons in the UI without server enforcement.
- Issuing stateless-only JWTs that cannot be revoked on staff removal.
- Assigning admin/staff roles to unverified emails or allowing email/password login for staff.
- Storing JWT signing secrets in client bundles or logging auth cookies/tokens.

## Verification Checklist
- [ ] Unauthenticated requests receive `401`; unauthorized role requests receive `403` (deny by default).
- [ ] Unverified email users cannot obtain roles or complete privileged actions.
- [ ] Logout and staff removal immediately invalidate the MongoDB session record.
- [ ] Owner/staff email+password attempts are rejected server-side.
- [ ] CSRF, CORS, and CSP headers are active and verified.
- [ ] Privileged actions write immutable audit log entries.
