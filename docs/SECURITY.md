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

## 4. OWASP ASVS Level 2 Internal Checklist Domains

Track pass/fail evidence before Phase 6 go-live across:
- **V1 Architecture & Threat Modeling**
- **V2 Authentication** (Firebase, email verification, staff Google+2SV)
- **V3 Session Management** (cookie flags, revocation, staff TTL)
- **V4 Access Control** (deny-by-default RBAC, IDOR checks)
- **V5 Validation, Sanitization & Encoding** (Zod `.strict()`, `sanitizeFilter`, output escaping)
- **V6 Cryptography** (HS256 secret length/rotation, TLS, encrypted off-VPS backups)
- **V7 Error Handling & Logging** (safe error envelope, Pino redaction, 180d/1y retention)
- **V8 Data Protection** (no secrets in code, no passwords, no product names in logs/analytics)
- **V9 Communications** (HTTPS/TLS everywhere, HSTS)
- **V12 Files & Resources** (magic bytes, SVG rejection, `sharp` WebP, UUID paths)
- **V13 API & Web Service** (rate limits, webhook HMAC, idempotency, CSRF/CORS)
- **V14 Configuration** (hardened VPS, Dependabot, `gitleaks`, licence audit, OWASP ZAP)

---

## 5. Licence Rule Enforcement

- Allowed: `MIT`, `Apache-2.0`, `BSD`, `ISC`.
- Exceptions: **MongoDB Server (`SSPL`)** and **`libvips` via `sharp` (`LGPL`)**.
- Keep all licence & copyright notices. CI blocks unapproved licences until explicitly reviewed.
