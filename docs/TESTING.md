# Testing, Observability & Go-Live Verification

**Status:** Draft — Executed continuously from Phase 2 and finalized in Phase 6

---

## 1. Testing Strategy

| Layer | Tooling | Mandatory Coverage |
| :--- | :--- | :--- |
| **Unit & Integration** | **Vitest** (MIT) | RBAC deny-by-default across all roles & unauthenticated calls; session revocation on logout & staff removal; discounts (`allowCouponOnSale`, expired coupons, 30-day lowest prior price); integer paise GST math (`CGST+SGST` vs `IGST` + rounding invariants); atomic oversell prevention under concurrent requests; duplicate, out-of-order, invalid-signature & late Razorpay webhooks (including auto-refund trigger); Pino redaction |
| **End-to-End, Responsive & A11y** | **Playwright** (Apache-2.0) | Browse → search/paginate → login → guest cart merge → 18+ confirm → test-mode checkout → My Orders → complaint form; responsive viewports (mobile, tablet, desktop); accessibility (semantic landmarks, labels, keyboard nav, contrast, `prefers-reduced-motion`); unticked analytics consent + withdrawal |
| **Security & Supply Chain** | **OWASP ZAP** (Apache-2.0), **gitleaks**, **Dependabot**, licence checker | Active/baseline ZAP scan against test environment; secret scanning on PR/push; dependency vulnerability alerts; automated permissive-licence check (with the 2 documented exceptions); internal **OWASP ASVS Level 2** review |

---

## 2. Observability & Pino Logging Rules

- Use **Pino** (`MIT`) for structured JSON logs across Next.js server and BullMQ workers.
- **Required fields per request/job log:** `timestamp`, `level`, `requestId`, `route` or `jobName`, `statusCode` / `outcome`, `durationMs`, and structured `err` (safe code/message) on failure.
- **Mandatory redaction (never log):**
  - Passwords, Firebase ID tokens, JWTs, cookies, `Authorization` headers, API keys, webhook secrets
  - **Email bodies** (HTML or plain text)
  - **Product names** (per DPDP / Master Plan Section 3.3)
  - Full street addresses or payment card/UPI details
- **DPDP email metadata log:** Store `messageId`, `emailType`, timestamp, and delivery status in MongoDB `emailLogs` / Pino for **≥ 1 year** (backed up), because Resend's free plan keeps data ~30 days.
- **CERT-In server log retention:** Keep server logs **≥ 180 days** (1-year DPDP retention covers personal-data logs).

---

## 3. CI Pipeline Gates (GitHub Actions)

1. Strict TypeScript type check (`tsc --noEmit`)
2. Lint & formatting checks
3. Vitest unit & integration suite
4. Dependency **licence audit** (`MIT`, `Apache-2.0`, `BSD`, `ISC` + MongoDB `SSPL` & `libvips` `LGPL` exceptions)
5. `gitleaks` secret scan & Dependabot alerts
6. Production Next.js build verification
7. Playwright E2E/responsive/a11y suite against test environment (pre-release / nightly)
8. Post-deploy health check (`/api/health`) with **auto-rollback** on failure

---

## 4. Pre-Go-Live Smoke Test Checklist (Phase 6)

- [ ] **Resend DNS:** SPF, DKIM, and DMARC verified for sending domain (`orders@drnambiars.com` proposed); test delivery to major providers & spam-folder check
- [ ] **SEO & Metadata:** `sitemap.xml`, `robots.txt`, canonical URLs, Open Graph metadata
- [ ] **Payments (live):** Low-value live prepaid order → GST invoice PDF (verifying `₹` renders & seller name size matches platform name) → refund → credit note
- [ ] **Shipping (live):** Pincode check, shipment creation, AWB generation, tracking link visible in "My Orders"
- [ ] **Compliance checks:** 30-day prior price display, 18+ gate, unticked analytics consent & withdrawal, complaint form copy email + reference number, Ayurvedic claims approval signed off
- [ ] **Backups & restore:** Encrypted off-VPS backup completed and restore drill verified for both MongoDB and uploaded images
- [ ] **OWASP ZAP & ASVS L2:** Internal findings triaged and critical/high issues resolved before handover
