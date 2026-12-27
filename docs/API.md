# API & Server Action Contract

**Status:** Draft — Exact payloads finalized alongside Phase 2–5 implementation  
**Validation:** Strict Zod schemas (`.strict()` — reject unknown keys and wrong types) at every boundary  
**Auth:** Deny-by-default guard inside every handler/action/data function ([AUTH-RBAC.md](AUTH-RBAC.md))

---

## 1. Conventions

- **Base path (REST Route Handlers):** `/api/...` (JSON UTF-8). Server Actions may be used for same-origin admin/UI mutations, calling the exact same domain service + Zod + RBAC layer.
- **Correlation ID:** Every request receives/propagates `x-request-id` logged via `pino`.
- **Pagination:** `?page=1&limit=20` (server enforces sane `maxLimit`, e.g. `50`).
- **Idempotency:** Payment/order-creation/refund mutations require an `Idempotency-Key` header or server-generated unique key enforced by MongoDB unique index.
- **Standard Error Envelope:**
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Human-safe summary",
      "requestId": "uuid-or-id"
    }
  }
  ```
  Never return stack traces, MongoDB error details, or internal file paths.
- **HTTP Status Codes:** `200`/`201` success, `400` validation, `401` unauthenticated, `403` forbidden (deny-by-default), `404` not found, `409` conflict (stock/idempotency/state), `422` business rule violation (expired batch, <18, unapproved product), `429` rate limited, `500`/`503` server/upstream failure.
- **Caching:** Public catalog `GET` routes may use Valkey cache; all `/api/auth/*`, `/api/cart/*`, `/api/orders/*`, `/api/admin/*`, `/api/checkout/*` return `Cache-Control: no-store`.

---

## 2. Endpoint Inventory (Draft)

### Public & Storefront
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check for Nginx / GitHub Actions auto-rollback (DB + Valkey status; no secrets) |
| `GET` | `/api/catalog/categories` | Public | Active categories (Valkey-cached) |
| `GET` | `/api/catalog/products` | Public | `published` products only; search, category filter, pagination (Valkey-cached) |
| `GET` | `/api/catalog/products/[slug]` | Public | Product detail incl. compliance fields & 30-day lowest prior price |
| `GET` | `/api/shipping/pincode/[code]` | Public (rate-limited) | Serviceability check via courier adapter |
| `POST` | `/api/complaints` | Public / Customer (rate-limited) | Validates fields, creates `referenceNumber`, queues customer copy email |
| `POST` | `/api/consents` | Public / Customer | Records privacy notice / unticked analytics consent or withdrawal |

### Auth & Session
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/session` | Firebase ID token | Verifies token, enforces Google-only for owner/staff, creates MongoDB session, sets cookie |
| `POST` | `/api/auth/logout` | Session | Revokes MongoDB session immediately and clears cookie |
| `GET` | `/api/auth/me` | Session | Returns current user safe profile + role + consent state |

### Cart, Checkout & Customer Orders
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/cart` | Customer+ | Authenticated cart with **server-computed** paise prices & GST preview |
| `POST` | `/api/cart/merge` | Customer+ | Merges guest cart items on login; re-validates status/stock/expiry |
| `PATCH` | `/api/cart/items` | Customer+ | Add/update/remove cart item (strict Zod qty bounds) |
| `POST` | `/api/cart/coupon` | Customer+ | Validate & apply/remove coupon respecting `allowCouponOnSale` |
| `POST` | `/api/checkout/initiate` | Customer+ | Requires `18+` confirmation; reserves stock; computes paise totals & GST split; creates Razorpay order |
| `POST` | `/api/checkout/verify` | Customer+ | Verifies Razorpay signature, amount (paise), currency, order ID |
| `GET` | `/api/orders` | Customer+ | Paginated list of own orders ("My Orders") |
| `GET` | `/api/orders/[orderNumber]` | Owner / Staff | Order snapshot, status timeline, tracking link |
| `GET` | `/api/orders/[orderNumber]/invoice` | Owner / Staff | Download GST invoice PDF (authorized) |
| `POST` | `/api/orders/[orderNumber]/cancel` | Owner / Staff | Cancellation per order state machine rules |
| `POST` | `/api/orders/[orderNumber]/return` | Owner / Staff | Request return per policy rules |

### Webhooks (External Providers)
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/webhooks/razorpay` | HMAC signature | Raw body signature check → persist in durable `webhookEvents` inbox → enqueue BullMQ job → `200` |
| `POST` | `/api/webhooks/courier` | Provider secret / sig | Durable inbox → enqueue BullMQ tracking sync job |

### Admin & Staff (Deny-by-Default RBAC)
| Method | Path | Required Capability Area | Notes |
| :--- | :--- | :--- | :--- |
| `GET/POST/PATCH` | `/api/admin/categories` | `Catalog Manager`+ | Invalidate Valkey cache |
| `GET/POST/PATCH` | `/api/admin/products` | `Catalog Manager`+ | Draft edits, compliance fields, price history |
| `POST` | `/api/admin/products/[id]/approve` | Named approver / `Store Admin`+ | Required before `publish` |
| `POST` | `/api/admin/products/[id]/publish` | `Store Admin`+ | Only `approved` products; invalidates cache |
| `POST` | `/api/admin/products/[id]/images` | `Catalog Manager`+ | Magic-byte check, reject SVG, `sharp` WebP UUID |
| `GET/POST/PATCH` | `/api/admin/batches` | `Catalog Manager`+ | Batch number, mfg/expiry dates, stock |
| `GET/POST/PATCH` | `/api/admin/coupons` | `Store Admin`+ | Coupon CRUD |
| `GET/POST/PATCH` | `/api/admin/delivery-charges` | `Store Admin`+ | Delivery fee rules |
| `GET` | `/api/admin/orders` | `Order/Shipping Staff`+ / `Support Staff` | Filter/paginate orders |
| `POST` | `/api/admin/orders/[id]/pack` | `Order/Shipping Staff`+ | Transition `paid` → `packed` |
| `POST` | `/api/admin/orders/[id]/ship` | `Order/Shipping Staff`+ | Create shipment & AWB via courier adapter |
| `POST` | `/api/admin/orders/[id]/return-inspect` | `Order/Shipping Staff`+ | Record inspection, optional batch restock |
| `POST` | `/api/admin/orders/[id]/refund` | `Finance/Refund Staff`+ | Full/partial refund within role limit (**Pending client**) |
| `POST` | `/api/admin/orders/[id]/resend-email` | `Support Staff`+ | Re-queue transactional email |
| `GET/PATCH` | `/api/admin/complaints` | `Support Staff`+ | View & update status (`acknowledged` / `resolved`) |
| `GET/POST/PATCH` | `/api/admin/staff` | `Super Admin` only | Assign/revoke roles (verified Google email only); revokes sessions on removal |
| `GET` | `/api/admin/audit-logs` | `Super Admin` / `Store Admin` | Read-only privileged action history |
| `GET` | `/api/admin/reconciliation` | `Finance/Refund Staff`+ | Daily Razorpay vs MongoDB reconciliation status |
