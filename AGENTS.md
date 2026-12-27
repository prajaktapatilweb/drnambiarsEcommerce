# AGENTS.md — Dr. Nambiar’s eCommerce Website (`DrNambiarECommerce`)

Global workspace rules for AI agents and contributors working on **Dr. Nambiar’s eCommerce Website** (`https://www.drnambiars.com/`).  
Source of truth: [docs/Master_Plan.md](docs/Master_Plan.md) and the Phase 1 specification suite in [docs/README.md](docs/README.md).

---

## 1. Project Context & Scope Baseline

- **Market & Currency:** All of India | INR (₹) | English | Customers **18 years and older only**.
- **Launch Catalog:** 3 products manufactured in India by Dr. Nambiar (1 oil: *Ortho Myline*; 2 teas, including *Detox Tea*). More will be added later.
- **Stack Baseline:** Next.js (App Router, **latest stable release**; Master Plan notes `16.5.2+` or `15.5.31+`), React, TypeScript, Tailwind CSS, Framer Motion, MongoDB Community Server (single-node Replica Set) + Mongoose + Zod, Firebase Auth, HS256 JWT (`jose`) + MongoDB sessions, Valkey + BullMQ + `rate-limiter-flexible`, Razorpay (prepaid only), Shiprocket (**Pending client**: Shiprocket vs direct courier), Resend (`orders@drnambiars.com` proposed), `pdf-lib`, `opossum`, `AbortController`, `pino`, `sharp`, Vitest, Playwright, OWASP ZAP, native Ubuntu LTS + Nginx + Brotli + SSL + PM2 (`git pull` deploys), GitHub Actions.
- **Node.js:** Use the **latest stable LTS release** at provisioning/scaffolding time.
- **Explicitly Out of Scope:** Cash on Delivery (COD), quantity-tier discounts, marketing emails, ticketing system, self-service DSAR portal, external penetration testing, load balancer at launch.
- **Security Target:** OWASP ASVS Level 2 used as an internal checklist, plus OWASP ZAP scans and internal testing before go-live.

---

## 2. Non-Negotiable Global Constraints

### 2.1 Strict TypeScript
- Enable `strict: true` in `tsconfig.json` (plus `noUncheckedIndexedAccess` recommended).
- **No `any`**, no blind type assertions (`as unknown as T`), and no ignoring TypeScript errors (`@ts-ignore` / `@ts-expect-error` without written justification).
- Validate **all** external inputs (route params, query strings, request bodies, server action payloads, webhooks, env vars) with **strict Zod schemas** that reject unknown fields and wrong types.

### 2.2 Permissive-Licence Rule (With Two Documented Exceptions)
- Every dependency must be free and use a **permissive licence**: `MIT`, `Apache-2.0`, `BSD` (`BSD-2-Clause` / `BSD-3-Clause`), or `ISC`.
- **Two documented exceptions** (both free for this store):
  1. **MongoDB Community Server** (`SSPL`)
  2. **`libvips`**, used internally by `sharp` (`LGPL`)
- Preserve all licence and copyright notices.
- Do **not** add GPL, AGPL, SSPL, or commercial-only packages beyond the two exceptions above without explicit written client approval.
- A CI licence check runs on every dependency. (**Pending client:** written acceptance of this licence rule.)

### 2.3 Deny-by-Default RBAC & Authentication
- Owner email from `.env` → `Super Admin`.
- `Super Admin` assigns: `Store Admin`, `Catalog Manager`, `Order/Shipping Staff`, `Finance/Refund Staff`, `Support Staff`.
- All other logins → `Customer`.
- **Deny by default:** Every route handler, server action, and data-layer function must explicitly verify authentication and required role/capability. **Next.js proxy/middleware is never the sole authorization check.**
- Assign roles **only to verified email addresses**.
- **Owner and staff sign in with Google only**, with 2-Step Verification turned on.
- Customers may use Google sign-in or email + password (with mandatory email verification). **No phone OTP, no email-link login, and the app stores no passwords.**
- Sessions use server-side HS256 JWT (`jose`) in `HttpOnly`, `Secure`, `SameSite=Lax` cookie paired with a **revocable session record in MongoDB**.

### 2.4 Paise-Only Server Math & Pricing Integrity
- **All money is stored and calculated on the server in integer paise** (`100` paise = `₹1`). Never use floating-point INR arithmetic for prices, discounts, tax, shipping, or refunds.
- Prices are **GST-inclusive**. The server splits tax into `CGST + SGST` (intra-state) or `IGST` (inter-state) from the authoritative seller state (**Pending client**).
- Never trust client-sent prices, totals, tax amounts, discounts, shipping fees, stock counts, or product status.
- **Valkey is never the source of truth** for stock, prices, orders, or totals.
- Discounts allowed: **MRP / Sale Price** and **Coupon Codes** only, governed by per-product `allowCouponOnSale`. Store price history and display the **lowest price of the previous 30 days** with any reduced price.

### 2.5 No Secrets in Code
- Never hardcode, commit, log, or expose secrets, API keys, service-account JSONs, JWT signing secrets, webhook secrets, or database/Valkey credentials.
- Read secrets from server-only environment variables validated at startup. Never prefix server secrets with `NEXT_PUBLIC_`.
- Never log email bodies, passwords, tokens, authorization headers, or cookies.
- Secret scanning (`gitleaks`) and dependency scanning (Dependabot) run in CI.

### 2.6 Data Hygiene & Compliance Guardrails
- Always call `mongoose.set('sanitizeFilter', true)` to mitigate NoSQL operator injection.
- **Images:** Validate real file type (magic bytes) and size, **re-encode every image to WebP** via `sharp` with random UUID filenames, and **reject SVG uploads**.
- **No product names in analytics or logs.**
- **Email logging (DPDP):** Resend free plan retains data ~30 days. Record each email’s message ID, type, timestamp, and delivery status in MongoDB / Pino logs for ≥ 1 year (backed up). **Do not log email bodies.**
- **Ayurvedic / health claims:** No product name, description, image, or review may violate the Drugs and Magic Remedies Act (e.g. obesity, rheumatism, diabetes, blood pressure). A named approver must approve every product before publishing.

### 2.7 No Silent Assumptions
- Never invent legal entity details, GSTIN, HSN codes, GST rates, FSSAI/AYUSH licence numbers, grievance officer contact details, refund limits per role, or approved policy copy.
- Keep all **Pending client** items explicitly marked as pending and tracked in [docs/QUESTIONS.md](docs/QUESTIONS.md).

---

## 3. Phase-by-Phase Stop Gates

Work proceeds strictly phase by phase. **STOP and request explicit user review/approval before moving to the next phase.**

| Phase | Scope | Gate |
| :--- | :--- | :--- |
| **Phase 1** | Spec freeze, `AGENTS.md`, skills, `docs/*.md` (Steps 1–2), VPS provisioning/hardening & test env (Steps 3–5) | Do not scaffold app code until Phase 1 Steps 1–2 are approved |
| **Phase 2** | Catalog schemas, admin CRUD, image upload, storefront, Valkey catalog cache | Stop for review before Phase 3 |
| **Phase 3** | Firebase Auth, revocable sessions, Zod/sanitizeFilter, rate limit/CSRF/CORS/CSP, RBAC + audit logs, DPDP notice/consent/complaint form | Stop for review before Phase 4 |
| **Phase 4** | Cart, server pricing, stock reservation, Razorpay orders/webhooks, idempotency, late-payment auto-refund, reconciliation, BullMQ queues | Stop for review before Phase 5 |
| **Phase 5** | Courier integration, My Orders, admin fulfilment, cancellations, returns, refunds | Stop for review before Phase 6 |
| **Phase 6** | Pino logging, Vitest, Playwright, licence/security scans, OWASP ZAP, ASVS L2 check, backups, Resend DNS, SEO, smoke tests, handover | Final go-live sign-off |

---

## 4. Workspace Skills (`.agents/skills/`)

Load the relevant skill before working in its domain:

| Skill | Domain |
| :--- | :--- |
| `nextjs-mongoose-architecture` | App Router patterns, Mongoose schemas, indexes, strict Zod, image uploads |
| `firebase-jwt-rbac` | Firebase login, revocable JWT/MongoDB sessions, deny-by-default RBAC, CSRF, audit logs |
| `commerce-pricing-gst-razorpay` | Paise math, discounts, 30-day price history, GST split, idempotency, stock reservation, webhooks |
| `valkey-bullmq-resilience` | Valkey cache, rate limits, BullMQ queues, DLQ, timeouts, circuit breakers |
| `storefront-ui-performance` | Mobile-first UI, motion, loaders, empty/error states, accessibility |
| `testing-observability` | Vitest, Playwright, Pino redaction, CI quality/security gates |
| `vps-nginx-deploy` | VPS hardening, Nginx + Brotli + SSL, MongoDB Replica Set, backups, auto-rollback |
| `india-compliance` | E-commerce rules (2026), Drugs & Magic Remedies Act, DPDP, CERT-In, GST |

---

## 5. Key Documentation (`docs/`)

- [docs/README.md](docs/README.md) — Index & reading order
- [docs/QUESTIONS.md](docs/QUESTIONS.md) — All **Pending client** items & unconfirmed spec clarifications
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | [docs/DATABASE.md](docs/DATABASE.md) | [docs/API.md](docs/API.md)
- [docs/AUTH-RBAC.md](docs/AUTH-RBAC.md) | [docs/PAYMENTS.md](docs/PAYMENTS.md) | [docs/ORDER-INVENTORY.md](docs/ORDER-INVENTORY.md) | [docs/SECURITY.md](docs/SECURITY.md)
- [docs/TESTING.md](docs/TESTING.md) | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | [docs/COMPLIANCE.md](docs/COMPLIANCE.md) | [docs/INCIDENT-RESPONSE.md](docs/INCIDENT-RESPONSE.md)

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
