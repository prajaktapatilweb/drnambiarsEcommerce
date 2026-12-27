# Security Architecture & OWASP ASVS Level 2 Target

**Status:** Draft — Security patch SLA and backup frequency **Pending client** ([QUESTIONS.md](QUESTIONS.md))  
**Target:** **OWASP ASVS Level 2** used as an internal checklist, plus **OWASP ZAP** scans and internal testing before go-live. No external penetration test is in scope. *(Note: No website can be guaranteed fully secure.)*

---

## 1. Security Principles

1. **Deny by default** across all routes, server actions, and data functions.
2. **Validate strictly** at every boundary with `.strict()` Zod schemas.
3. **Never trust the client** for prices, tax, discounts, stock, role, or payment status.
4. **Least privilege & isolation:** localhost-only MongoDB/Valkey with auth, key-only SSH, non-root app process.
5. **Defense in depth:** Middleware may assist UX, but auth/RBAC/CSRF/validation run inside handlers and domain functions.
6. **Zero secrets in code** or client bundles (`NEXT_PUBLIC_` restricted to public Firebase client config only).

---

## 2. Threat Surface & Mitigations

| Area | Threat | Control |
| :--- | :--- | :--- |
| **Auth & Sessions** | Token theft, brute force, staff takeover | Firebase Auth (no app-stored passwords), Google-only + 2SV for owner/staff, HS256 JWT (`jose`) in `HttpOnly; Secure; SameSite=Lax` cookie, MongoDB revocable session record, short staff TTL, login rate limiting |
| **Authorization** | IDOR, privilege escalation | Deny-by-default RBAC in every handler/action/data fn; ownership check on customer orders/invoices; verified emails only |
| **Injection** | NoSQL operator injection, XSS | `mongoose.set('sanitizeFilter', true)`, `.strict()` Zod schemas, React escaping, strict CSP, no unsafe `dangerouslySetInnerHTML` |
| **CSRF & CORS** | Cross-site state mutation | CSRF protection for cookie-auth state-changing routes, strict same-origin / explicit CORS allowlist, `SameSite=Lax` |
| **File Uploads** | Malicious SVG/XSS, polyglot files, path traversal | Validate real file signature (magic bytes) & max size, **reject SVG**, **re-encode every image to WebP** via `sharp`, random UUID filenames, Nginx serves `/uploads` read-only with `X-Content-Type-Options: nosniff` |
| **Payments & Webhooks** | Amount tampering, replay, oversell | Server Razorpay order in paise, HMAC signature + amount + order ID verification, unique idempotency index, durable webhook inbox, Replica Set transactions |
| **Abuse / DoS** | Credential stuffing, API scraping, spam | `rate-limiter-flexible` backed by Valkey (login, checkout, search, complaints, pincode check); request body limits; Nginx rate/connection tuning |
| **Secrets & Supply Chain** | Leaked keys, vulnerable deps, licence drift | Server-only env vars, `gitleaks` secret scan, Dependabot, automated CI **licence check** (permissive + 2 documented exceptions), patch SLA (**Pending client**) |
| **Observability & Privacy** | PII/secret leakage in logs | `pino` redaction rules: strip tokens, cookies, auth headers, passwords, email bodies, full addresses, **product names** |
| **Infrastructure** | Exposed DB/cache, SSH brute force | Firewall (`80`, `443`, SSH only), SSH key-only, `fail2ban`, automatic OS security updates, MongoDB/Valkey localhost-only with auth |

---

## 3. Recommended Security Headers (Baseline)

Enforced via Nginx and/or Next.js config (tuned during Phase 3 once exact script/analytics origins are confirmed):
- `Strict-Transport-Security` (HSTS)
- `Content-Security-Policy` (strict; allow only self, Firebase Auth, Razorpay Checkout, and GA only if enabled)
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-Frame-Options: DENY` (or `frame-ancestors 'none'` in CSP)
- `Permissions-Policy` (disable unused camera, microphone, geolocation, etc.)

---

## 4. OWASP ASVS Level 2 Internal Verification Checklist

Status legend: `IMPLEMENTED` (code/config in repo) · `PENDING_OPS` (verified during VPS/staging run) · `PENDING_CLIENT` (awaits client input/sign-off).

| Domain | Control Requirement | Status | Evidence / File Path |
| :--- | :--- | :--- | :--- |
| **V1 Architecture** | Separate test/staging and production environments; no secrets in repo | `IMPLEMENTED` | [DEPLOYMENT.md](DEPLOYMENT.md), [.env.example](../.env.example), [.github/workflows/ci.yml](../.github/workflows/ci.yml) |
| **V2 Authentication** | Firebase Auth (no app-stored passwords), email verification, Google-only + 2SV for owner/staff | `IMPLEMENTED` | `src/lib/firebase-admin.ts`, `src/app/api/auth/session/route.ts`, `tests/rbac-sessions.test.ts` |
| **V3 Session Management** | HS256 JWT (`jose`) in `HttpOnly; Secure; SameSite=Lax` cookie + revocable MongoDB session, short staff TTL | `IMPLEMENTED` | `src/lib/session.ts`, `src/models/Session.ts`, `src/app/api/auth/logout/route.ts` |
| **V4 Access Control** | Deny-by-default RBAC in every route/action; `requireOwnership` cross-customer isolation; `support_staff` PII masking | `IMPLEMENTED` | `src/lib/rbac.ts`, `src/app/api/orders/[orderNumber]/route.ts`, `src/app/api/admin/**`, `tests/rbac-sessions.test.ts` |
| **V5 Validation & Encoding** | `.strict()` Zod schemas at boundaries; `mongoose.set('sanitizeFilter', true)`; React escaping; no unsafe HTML | `IMPLEMENTED` | `src/lib/validators/*.ts`, `src/lib/db.ts`, JSON-LD `<` escape in `src/app/(storefront)/products/[slug]/page.tsx` |
| **V6 Cryptography** | Strong `JWT_SECRET` (≥32 chars), timing-safe HMAC/API-key checks, TLS 1.2/1.3, AES-256-PBKDF2 encrypted backups | `IMPLEMENTED` | `src/lib/env.ts`, `src/lib/razorpay.ts`, `src/app/api/webhooks/shipping/track/route.ts`, `ops/scripts/backup.sh` |
| **V7 Error Handling & Logging** | Safe error envelope (no stack traces), Pino redaction (secrets, PII, email bodies, product names), 180d/1y retention | `IMPLEMENTED` | `src/lib/api-error.ts`, `src/lib/logger.ts`, `tests/logger-redaction.test.ts` |
| **V8 Data Protection** | DPDP privacy notice, unticked analytics consent + withdrawal, no passwords/email bodies/product names in logs | `IMPLEMENTED` | `src/app/(storefront)/account/page.tsx`, `src/models/EmailLog.ts`, `src/lib/email-service.ts` |
| **V9 Communications** | HTTPS-only with HSTS preload, strict CSP, `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY` | `IMPLEMENTED` | `ops/nginx/drnambiars.conf` (verify live via TLS test at go-live) |
| **V12 Files & Resources** | Magic-byte check, reject SVG, `sharp` WebP re-encode, random UUID filenames, read-only Nginx `/uploads/` | `IMPLEMENTED` | `src/lib/image-upload.ts`, `ops/nginx/drnambiars.conf` |
| **V13 API & Web Service** | Valkey rate limiting, CSRF origin check, webhook HMAC/API-key auth, durable inbox, idempotency, `opossum` + `AbortController` | `IMPLEMENTED` | `src/lib/rate-limit.ts`, `src/lib/csrf.ts`, `src/lib/resilience.ts`, `src/app/api/webhooks/**`, `src/lib/refunds.ts` |
| **V14 Configuration** | `gitleaks`, Dependabot, licence check, OWASP ZAP baseline scan, SSH auto-rollback, encrypted restore drill | `PENDING_OPS` | `.github/workflows/ci.yml`, `.github/dependabot.yml`, `.github/workflows/zap-scan.yml`, `.github/workflows/deploy.yml`, `ops/scripts/restore-test.sh` |
| **V14 Client Items** | Written acceptance of licence rule (`caniuse-lite` `CC-BY-4.0` + 2 exceptions), patch SLA, backup frequency | `PENDING_CLIENT` | [QUESTIONS.md](QUESTIONS.md) |

---

## 5. Licence Rule Enforcement

- Allowed: `MIT`, `Apache-2.0`, `BSD`, `ISC`.
- Exceptions: **MongoDB Server (`SSPL`)** and **`libvips` via `sharp` (`LGPL`)**.
- Keep all licence & copyright notices. CI blocks unapproved licences until explicitly reviewed.
