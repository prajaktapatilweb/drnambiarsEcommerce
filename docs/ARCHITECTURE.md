# System Architecture

**Status:** Draft (stack choices Frozen per `Master_Plan.md`; unconfirmed values tagged **Pending client**)  
**Runtime Target:** Latest stable **Next.js** (App Router) and latest stable **Node.js LTS**

---

## 1. High-Level Topology (Single Indian-Region VPS)

```mermaid
flowchart LR
    User["Customer / Staff Browser"] -->|"HTTPS (443) + Brotli"| Nginx["Nginx Reverse Proxy & Static Media"]
    Nginx -->|"localhost"| Next["Next.js App Router (Node.js LTS)"]
    Nginx -->|"WebP read-only"| Media["VPS Media Storage (/uploads)"]

    Next -->|"Mongoose (sanitizeFilter=true)"| Mongo["MongoDB Community (Single-Node Replica Set, localhost, auth)"]
    Next -->|"Cache & Rate Limit"| Valkey["Valkey (localhost, auth)"]
    Next -->|"Enqueue Jobs"| BullMQ["BullMQ Workers (Node.js)"]

    BullMQ --> Mongo
    BullMQ --> Valkey
    BullMQ -->|"Email API (100/day, 3k/mo)"| Resend["Resend"]
    BullMQ -->|"PDF Gen"| PDFLib["pdf-lib (embedded ₹ font)"]
    BullMQ -->|"Shipment / AWB / Tracking"| Courier["Shiprocket (Pending client)"]

    Next -->|"Verify ID Token"| Firebase["Firebase Authentication"]
    Next -->|"Orders / Refunds / Reconcile"| Razorpay["Razorpay (Prepaid)"]
    Razorpay -->|"Webhook -> Durable Inbox"| Next
```

> **Trust boundary:** MongoDB (`27017`) and Valkey (`6379`) bind strictly to `localhost` with authentication enabled. Only `80`, `443`, and key-only SSH are reachable externally.

---

## 2. Technology Stack & Licence Compliance

**Licence Rule:** Permissive licences only (`MIT`, `Apache-2.0`, `BSD`, `ISC`). **Two documented exceptions** (both free for this store): MongoDB Server (`SSPL`) and `libvips` via `sharp` (`LGPL`). **Pending client:** written acceptance.

| Layer | Selection | Licence | Key Architectural Notes |
| :--- | :--- | :--- | :--- |
| Framework | Next.js (App Router, **latest stable**) + React + TypeScript | MIT / Apache-2.0 | Stateless server; Server Components default |
| Styling & Motion | Tailwind CSS + Framer Motion | MIT | Mobile-first; `prefers-reduced-motion` |
| Database | MongoDB Community Server + Mongoose + Zod | **SSPL** (exception) / MIT / MIT | Single-node Replica Set for transactions |
| Auth | Firebase Authentication | Hosted (free tier) | Google + email/password (verified). No passwords stored by app |
| Sessions | HS256 JWT (`jose`) + MongoDB session record | MIT | `HttpOnly`, `Secure`, `SameSite=Lax`, revocable |
| Media | VPS storage + `sharp` + Nginx | Apache-2.0 (**`libvips` LGPL** exception) | Magic-byte check, WebP re-encode, UUID names, reject SVG |
| Cache & Queues | Valkey + BullMQ + `rate-limiter-flexible` | BSD-3-Clause / MIT / ISC | Valkey never source of truth for stock/totals |
| Payments | Razorpay (prepaid only) | Paid per txn | Hosted checkout; server order creation & verification |
| Shipping | Shiprocket (**Pending client**: vs direct courier) | Paid courier charges | Behind adapter interface for provider flexibility |
| Email | Resend (`orders@drnambiars.com` proposed) | Free tier (100/day, 3k/mo) | Behind provider-swappable interface; SPF/DKIM/DMARC |
| Invoices | `pdf-lib` + embedded ₹ font | MIT | Sequential GST invoices & credit notes |
| Resilience & Logs | `opossum`, `AbortController`, `pino` | Apache-2.0 / MIT | Circuit breakers, timeouts, PII-redacted logs |
| Testing & Security | Vitest, Playwright, OWASP ZAP, `gitleaks` | MIT / Apache-2.0 | ASVS L2 internal checklist |
| Hosting & CI/CD | Single Indian VPS (Ubuntu LTS + Nginx) + GitHub Actions | Paid VPS | Health-check auto-rollback; no load balancer at launch |

---

## 3. Architectural Principles & Module Boundaries

Suggested server domain layout (to be scaffolded in Phase 2):

- `catalog` — Categories, products, variants, batches, price history, Valkey cache read-through & invalidation
- `auth` — Firebase token verification, MongoDB session store, HS256 JWT issuance/revocation, RBAC guards
- `cart` — Authenticated cart, guest-to-user merge on login
- `pricing` — Integer paise calculator, MRP/sale/coupon rules, `allowCouponOnSale`, 30-day lowest prior price, GST split
- `inventory` — Stock reservation w/ TTL, atomic decrement, batch/expiry checks, restock
- `payments` — Razorpay order creation, signature verification, durable webhook inbox, refunds, reconciliation
- `orders` — Immutable order snapshots, state machine transitions, tracking
- `shipping` — Courier adapter (pincode check, shipment, AWB, tracking)
- `invoices` — Sequential numbering, `pdf-lib` invoice & credit note generation
- `emails` — Provider-swappable email interface, Resend adapter, BullMQ throttling/retry, metadata logging
- `compliance` — Consents, 18+ confirmation, grievance complaint intake, DSAR workflow records
- `audit` — Immutable audit log writer for privileged actions

---

## 4. Resilience & External Integration Controls

| Dependency | Timeout | Circuit Breaker | Failure Behavior |
| :--- | :--- | :--- | :--- |
| Firebase Admin Auth | `AbortController` / SDK timeout (exact ms TBD) | Optional / retry transient | Fail closed (`401`/`503`) |
| Razorpay API | `AbortController` | `opossum` | No optimistic "paid" state; webhook/reconciliation recovers |
| Courier API | `AbortController` | `opossum` | Retry via BullMQ; move exhausted jobs to DLQ + admin alert |
| Resend API | `AbortController` | `opossum` | Defer on daily quota; retry via BullMQ; DLQ + admin alert |

- **Valkey Cache Policy:** Only public catalog reads (`published` products, categories, active delivery rules) are cached in Valkey. Admin mutations explicitly invalidate matching keys. Valkey is **never** consulted as the authority for stock, prices, order state, or session validity.
- **Process Separation:** Run the Next.js server and BullMQ worker(s) natively on Ubuntu LTS as separate **PM2**-managed processes defined in [../ecosystem.config.cjs](../ecosystem.config.cjs) (with `pm2 save` and `pm2 startup`), sharing the same codebase and localhost-only MongoDB/Valkey services. Deploy via `git pull` → `npm ci` → `npm run build` → `pm2 reload ecosystem.config.cjs`.

---

## 5. Request Lifecycle

1. **Nginx** terminates TLS, applies Brotli and edge headers, routes `/uploads/*` read-only with safe headers, proxies app traffic to Next.js.
2. **Next.js Route Handler / Server Action** attaches request correlation ID (`pino`), enforces rate limiting (`rate-limiter-flexible`), validates CSRF/Origin, parses input with `.strict()` Zod schema.
3. **Auth & RBAC guard** verifies HS256 JWT + active MongoDB session record and checks required role/capability (**deny by default**).
4. **Domain service** executes business logic (integer paise math, transactions on Replica Set where needed), writes audit log for privileged actions, enqueues async side effects in BullMQ.
5. **Response** returns explicit DTO (never raw Mongoose doc) with no-store cache headers on private/admin routes.
