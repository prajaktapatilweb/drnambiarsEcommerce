---
name: testing-observability
description: Use when writing Vitest unit/integration tests, Playwright E2E/responsive/a11y tests, Pino structured logging with redaction, or CI security/licence gates.
---

# Testing & Observability

Source of truth: [docs/TESTING.md](../../../docs/TESTING.md), [docs/SECURITY.md](../../../docs/SECURITY.md), [docs/COMPLIANCE.md](../../../docs/COMPLIANCE.md).

## When to Use
- Writing or running Vitest unit/integration suites.
- Writing or running Playwright E2E, responsive, and accessibility tests.
- Configuring Pino logging, request correlation IDs, latency metrics, or redaction rules.
- Setting up GitHub Actions CI checks (licence audit, Dependabot, gitleaks, OWASP ZAP).

## Hard Rules
- **Pino structured logging:**
  - Log request ID, route/action name, HTTP status, response time (`ms`), and structured errors.
  - **Redact PII and secrets:** Never log passwords, tokens, cookies, auth headers, email bodies, full addresses, or **product names**.
  - Retain server logs ≥ 180 days (CERT-In) and personal-data / email metadata logs ≥ 1 year (DPDP).
- **Vitest mandatory coverage areas:**
  - RBAC deny-by-default across every role and unauthenticated access.
  - Session revocation (logout, role change, staff removal).
  - Discounts (`allowCouponOnSale` true/false, expired coupons, 30-day lowest prior price).
  - GST math (integer paise, intra-state CGST+SGST, inter-state IGST, rounding invariants).
  - Oversell prevention under concurrent requests.
  - Duplicate, out-of-order, invalid-signature, and late webhooks (including auto-refund trigger).
- **Playwright mandatory coverage areas:**
  - End-to-end browse → login → cart merge → checkout (test mode) → My Orders.
  - Responsive viewport checks (mobile, tablet, desktop).
  - Accessibility checks (keyboard nav, labels, contrast/landmarks).
  - Consent (unticked analytics by default, withdrawal) and complaint submission flow.
- **CI & security gates:**
  - Automated licence check enforcing the permissive-licence rule + 2 documented exceptions.
  - `gitleaks` secret scanning and Dependabot dependency alerts.
  - OWASP ZAP scan and internal testing against **OWASP ASVS Level 2** before go-live.

## Anti-Patterns
- Using `console.log` in production server code instead of `pino`.
- Logging full request bodies, webhook raw secrets, email HTML/text bodies, or product names.
- Mocking away authorization or pricing logic in integration tests that are meant to prove correctness.

## Verification Checklist
- [ ] All Vitest suites pass, including concurrency/oversell and webhook idempotency tests.
- [ ] Playwright E2E, responsive, and a11y tests pass against the test environment.
- [ ] Pino redaction verified by automated test (secrets, email bodies, product names absent).
- [ ] Licence check, `gitleaks`, and Dependabot workflows configured.
- [ ] Pre-launch OWASP ZAP scan report reviewed and critical/high issues resolved.
