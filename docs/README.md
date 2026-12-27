# DrNambiarECommerce — Phase 1 Documentation Index

**Client / Brand:** Dr. Nambiar’s eCommerce Website (`https://www.drnambiars.com/`)  
**Project Name:** `DrNambiarECommerce`  
**Prepared By:** Prajakta Patil  
**Baseline Input:** [Master_Plan.md](Master_Plan.md) (Version 2, Draft — Updated 27 December 2026)  
**Agent Rules:** [../AGENTS.md](../AGENTS.md)

---

## Status Legend

- **Frozen** — Agreed baseline from `Master_Plan.md` or user sign-off; changes require explicit approval.
- **Draft** — Proposed engineering structure; subject to review before Phase 2+ implementation.
- **Pending client** — Requires client-supplied data, legal/accountant confirmation, or written decision (tracked in [QUESTIONS.md](QUESTIONS.md)).

---

## Reading Order & Document Map

| # | Document | Purpose | Primary Phase |
| :-: | :--- | :--- | :--- |
| 1 | [REQUIREMENTS.md](REQUIREMENTS.md) | Functional & non-functional requirements, out-of-scope, launch constraints | Phase 1–6 |
| 2 | [ARCHITECTURE.md](ARCHITECTURE.md) | System topology, tech stack & licence rule, resilience, Mermaid component diagram | Phase 1–4 |
| 3 | [DATABASE.md](DATABASE.md) | MongoDB Replica Set collections, schemas, indexes, snapshots, retention | Phase 2–4 |
| 4 | [API.md](API.md) | Route Handler / Server Action conventions, Zod validation, error envelope, endpoint inventory | Phase 2–5 |
| 5 | [AUTH-RBAC.md](AUTH-RBAC.md) | Firebase Auth, revocable HS256 JWT/MongoDB sessions, deny-by-default RBAC | Phase 3 |
| 6 | [PAYMENTS.md](PAYMENTS.md) | Paise math, GST split, discounts, 30-day prior price, Razorpay, webhooks, reconciliation | Phase 4 |
| 7 | [ORDER-INVENTORY.md](ORDER-INVENTORY.md) | Order state machine, cart merge, stock reservation, shipping, returns, emails | Phase 4–5 |
| 8 | [SECURITY.md](SECURITY.md) | OWASP ASVS L2 checklist, threat mitigations, headers, uploads, secret/licence scanning | Phase 2–6 |
| 9 | [TESTING.md](TESTING.md) | Vitest, Playwright, Pino redaction, CI gates, OWASP ZAP, smoke tests | Phase 6 |
| 10 | [DEPLOYMENT.md](DEPLOYMENT.md) | Indian VPS, Nginx/Brotli/SSL, DB/Valkey hardening, CI/CD auto-rollback, backups | Phase 1 & 6 |
| 11 | [COMPLIANCE.md](COMPLIANCE.md) | E-commerce rules (2026), Drugs & Magic Remedies Act, DPDP, CERT-In, GST | Phase 2–6 |
| 12 | [INCIDENT-RESPONSE.md](INCIDENT-RESPONSE.md) | Severity tiers, CERT-In 6h, DPDP 72h, operational runbooks, post-incident review | Phase 6+ |
| 13 | [QUESTIONS.md](QUESTIONS.md) | Consolidated **Pending client** items and unconfirmed engineering clarifications | Ongoing |

---

## Execution Roadmap (6 Phases)

| Phase | Summary | Status |
| :--- | :--- | :--- |
| **Phase 1** | Steps 1–2: `AGENTS.md`, 8 skills, Phase 1 docs (this suite). Steps 3–5: VPS provisioning, hardening, test environment. | Steps 1–2 in review; Steps 3–5 pending |
| **Phase 2** | Catalog schemas, admin CRUD, draft/approve/publish, image uploads, storefront, Valkey cache | Pending Phase 1 approval |
| **Phase 3** | Firebase Auth, revocable sessions, Zod/`sanitizeFilter`, rate limit/CSRF/CORS/CSP, RBAC, audit logs, DPDP notice/consent/complaint form | Pending |
| **Phase 4** | Cart, server pricing, stock reservation, Razorpay orders/webhooks, idempotency, late-payment auto-refund, reconciliation, BullMQ queues | Pending |
| **Phase 5** | Courier integration, My Orders, admin fulfilment, cancellations, returns, refunds | Pending |
| **Phase 6** | Pino logging, Vitest, Playwright, licence/security scans, OWASP ZAP, ASVS L2 check, backups, Resend DNS, SEO, smoke tests, handover | Pending |

---

## Workspace Skills (`.agents/skills/`)

- `nextjs-mongoose-architecture`
- `firebase-jwt-rbac`
- `commerce-pricing-gst-razorpay`
- `valkey-bullmq-resilience`
- `storefront-ui-performance`
- `testing-observability`
- `vps-nginx-deploy`
- `india-compliance`
