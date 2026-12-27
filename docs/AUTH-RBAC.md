# Authentication, Sessions & RBAC

**Status:** Draft — Role refund limits and exact staff session TTL marked **Pending client** / unconfirmed in [QUESTIONS.md](QUESTIONS.md)

---

## 1. Authentication Methods

| Audience | Allowed Methods | Requirements | Forbidden |
| :--- | :--- | :--- | :--- |
| **Customers** | Firebase **Google sign-in** and **Email + Password** | Mandatory **email verification** before cart/checkout/role | Phone OTP, email-link (magic link), passwords stored by app |
| **Owner (`Super Admin`) & Staff** | Firebase **Google sign-in ONLY** | Verified email + **Google 2-Step Verification (2SV)** enabled | Email + password login, phone OTP, email-link |

Firebase Authentication stores password hashes for email+password customers. `DrNambiarECommerce` **never stores passwords or password hashes**.

---

## 2. Login, Session & Revocation Flow

```mermaid
sequenceDiagram
    participant Browser
    participant Firebase
    participant NextJS as Next.js Server
    participant Mongo as MongoDB (sessions/users)

    Browser->>Firebase: Sign in (Google or Email+Password)
    Firebase-->>Browser: Firebase ID Token
    Browser->>NextJS: POST /api/auth/session (ID Token)
    NextJS->>Firebase: Verify ID Token (email_verified, provider)
    alt Owner/Staff with non-Google provider or unverified email
        NextJS-->>Browser: 403 Forbidden (deny)
    else Valid login
        NextJS->>Mongo: Upsert user + determine role (env owner -> Super Admin)
        NextJS->>Mongo: Create revocable session record (short TTL for staff)
        NextJS-->>Browser: Set-Cookie: HS256 JWT (HttpOnly, Secure, SameSite=Lax)
    end

    Note over Browser,Mongo: On every protected request
    Browser->>NextJS: Request with session cookie
    NextJS->>NextJS: Verify HS256 JWT signature & exp (jose)
    NextJS->>Mongo: Confirm session active, not revoked, not expired
    NextJS->>NextJS: Enforce deny-by-default RBAC capability check
```

### Cookie & JWT Rules
- Signed with **HS256** using `jose` and a server-only secret (`JWT_SECRET`).
- Cookie attributes: `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`.
- Contains minimal claims: `sub` (`userId`), `jti` (`sessionId`), `iat`, `exp`. **Do not rely solely on a role claim inside the JWT** — verify active session & current role from MongoDB so revocations/demotions take effect immediately.
- **Short expiry for staff** sessions (exact duration tracked in [QUESTIONS.md](QUESTIONS.md)).
- **Immediate revocation triggers:** user logout, staff removal, role downgrade, account deactivation, suspected compromise.

---

## 3. Deny-by-Default RBAC Model

- **Bootstrap:** Owner email configured in server `.env` (`SUPER_ADMIN_EMAIL`) maps to `Super Admin`.
- **Assignment:** Only `Super Admin` assigns/revokes: `Store Admin`, `Catalog Manager`, `Order/Shipping Staff`, `Finance/Refund Staff`, `Support Staff`.
- **Default:** All other verified logins receive `Customer`.
- **Verified emails only:** Unverified email addresses never receive elevated roles.
- **Enforcement rule:** Permissions are checked inside **every route handler, server action, and data-layer function**. Next.js proxy/middleware is **never** the sole authorization check.

### Draft Capability Matrix (`Draft — Pending client approval`)

| Capability | `Super Admin` | `Store Admin` | `Catalog Manager` | `Order/Shipping` | `Finance/Refund` | `Support` | `Customer` |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Manage staff & roles | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| View audit logs | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Manage categories, products (draft), batches, images | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Approve product for publish | **Named approver** (**Pending client**) | TBD | ❌ | ❌ | ❌ | ❌ | ❌ |
| Publish / unpublish product | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Manage coupons & delivery charges | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| View all orders | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | Own only |
| Pack / ship / return-inspect & restock | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Issue full / partial refund | **Pending client** limit | **Pending client** limit | ❌ | ❌ | **Pending client** limit | ❌ | ❌ |
| View reconciliation & invoices | ✅ | ✅ | ❌ | ❌ | ✅ | ❌ | Own invoice |
| Resend transactional emails | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ | ❌ |
| Handle complaints / DSAR follow-up | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ | Submit own |
| Cart, checkout, cancel/return request | — | — | — | — | — | — | ✅ (own) |

> Every unlisted combination is **denied (`403`)** by default.

---

## 4. Audit Logging for Privileged Actions

Record an immutable entry in `auditLogs` for:
- Staff role assignment, change, or removal (plus forced session revocation)
- Product approval, publish/unpublish, price change, batch stock adjustment
- Coupon & delivery charge changes
- Order cancellation, manual status override, return inspection/restock
- Refund initiation (full/partial/auto-refund)
- Complaint resolution & DSAR execution

Do **not** store passwords, raw auth tokens, cookies, or email bodies in audit logs.
