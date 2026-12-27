# Dr. Nambiar’s eCommerce Website — Master Project Plan (Version 2, Draft)

**Client / Brand:** Dr. Nambiar’s eCommerce Website (`https://www.drnambiars.com/`)
**Project Name:** `DrNambiarECommerce`
**Prepared By:** Prajakta Patil
**Updated:** 27 December 2026
**Project Type:** New online store. The current website is for information only; this build will do the selling.
**Catalog at launch:** 3 products (1 oil, Ortho Myline, and 2 teas, including Detox Tea). More will be added later.
**Manufacturer and Seller:** Dr. Nambiar manufactures the products, all made in India. Legal business type is **Pending client**.
**Target Market:** All of India | **Currency:** INR | **Language:** English
**Customers:** 18 years and older only.

Items marked **Pending client** must be answered before the related work is finalised.

---

## 0. Scope Baseline

- Product catalog with categories, search and pagination
- Admin management of products, stock, batches, prices, coupons and delivery charges
- Customer login, cart, prepaid checkout and GST-inclusive invoice
- Order tracking ("My Orders"), cancellation, returns and refunds
- Transactional email
- Complaint (grievance) handling
- Privacy, consent and legal pages

**Not in scope:** Cash on Delivery, quantity-tier discounts, marketing emails.

**Security target:** OWASP ASVS Level 2 used as an internal checklist, with OWASP ZAP scans and internal testing before go-live. No external penetration test is in scope. No website can be guaranteed fully secure.

---

## 1. Technology Stack

**Licence rule:** Libraries must be free with a permissive licence (MIT, Apache-2.0, BSD or ISC). Two stated exceptions, both free for this store: MongoDB Server (SSPL) and `libvips`, which `sharp` uses (LGPL). Keep all licence and copyright notices. A strict "MIT only" rule is not possible with this stack. **Pending client:** written acceptance of this rule.

| Layer | Selection | Licence / Notes |
| :--- | :--- | :--- |
| **Frontend & Backend** | Next.js (App Router) + React + TypeScript | MIT (TypeScript: Apache-2.0). Next.js 16.5.2 or 15.5.31 or later. Stateless. |
| **Styling & Motion** | Tailwind CSS + Framer Motion | MIT. Mobile-first, respects `prefers-reduced-motion`. |
| **Database** | MongoDB Community Server + Mongoose + Zod | Server: SSPL. Mongoose and Zod: MIT. |
| **Authentication** | Firebase Authentication: Google sign-in **and** email + password with email verification | Hosted service, no-cost plan. Firebase stores password hashes; the app stores no passwords. No phone OTP or email-link login. |
| **Sessions** | Server-side HS256 JWT (`jose`) in `HttpOnly`, `Secure`, `SameSite=Lax` cookie + session record in MongoDB | MIT. Sessions can be revoked. |
| **Media** | VPS storage + `sharp` + Nginx | `sharp`: Apache-2.0. WebP, random UUID file names. |
| **Cache & Queues** | **Valkey** + BullMQ + `rate-limiter-flexible` | BSD-3-Clause / MIT / ISC. Never the source of truth for stock or totals. |
| **Payments** | Razorpay (prepaid only) | Hosted checkout. Paid service, charged per transaction. |
| **Shipping** | Shiprocket | Paid courier charges. **Pending client:** Shiprocket or one courier company directly. |
| **Email** | Resend (free plan) from `orders@drnambiars.com`, replies to client Gmail | 100 emails a day, 3,000 a month. Needs a verified domain (SPF, DKIM). API key kept only on the server. |
| **Invoices** | `pdf-lib` with an embedded font that prints ₹ | MIT |
| **Resilience & Observability** | `opossum`, `AbortController`, `pino` (includes response times and errors) | Apache-2.0 / MIT |
| **Testing** | Vitest + Playwright; OWASP ZAP | MIT / Apache-2.0 |
| **Hosting** | Single VPS in an Indian region (Ubuntu LTS + Nginx + Brotli + SSL) | Paid. No load balancer at launch. |
| **CI/CD** | GitHub + GitHub Actions | Health-check auto-rollback. |

**Running costs (accepted):** VPS, domain, courier charges, Razorpay fees.

---

## 2. Business Logic & Rules

### 2.1 Dynamic backend management
Admin manages products, prices, stock, delivery charges and these product fields:
- Product type: Ayurvedic medicine or food
- Manufacturer, manufacturing licence or FSSAI licence number
- Ingredients with quantities, dosage, warnings
- Batch number, manufacturing date, expiry / best-before date
- Country of origin, HSN code, GST %
- Status: draft, approved, published

### 2.2 Discounts
- Only MRP / Sale Price and Coupon Codes.
- Per-product setting `allowCouponOnSale` decides whether both may apply.
- Price history is stored. A reduced price is shown with the lowest price of the previous 30 days.

### 2.3 Pricing and tax
- Prices are GST-inclusive; the server splits CGST+SGST or IGST.
- All money is calculated on the server in paise.

### 2.4 Payment and checkout
- Prepaid only through Razorpay. No COD.
- Guests can browse. Cart and checkout need login, with cart merge.
- Customer confirms being 18 or older.

### 2.5 Roles (RBAC)
- Owner email in `.env` → Super Admin.
- Super Admin assigns: Store Admin, Catalog Manager, Order/Shipping Staff, Finance/Refund Staff, Support Staff.
- All other logins → Customer.
- Roles are given only to verified email addresses.
- Owner and staff sign in with Google only, with 2-Step Verification turned on.
- Permissions are checked in every route handler, server action and data function. Next.js proxy (middleware) is never the only check.
- Deny by default.

### 2.6 Order tracking
Customer sees: paid, packed, shipped, out for delivery, delivered, cancelled, returned, refunded, plus the courier tracking link.
Dr. Nambiar's team packs; a courier delivers.

### 2.7 Emails
Order confirmation, payment failed, shipped, delivered, order cancelled, return received, refund, complaint acknowledgement, new-order alert (admin), low-stock alert (admin). Sent through Resend and queued with BullMQ. Emails over the daily limit wait in the queue and retry. Admin is alerted on failures. Email code is written so the provider can be changed.

---

## 3. Legal and Compliance

A lawyer and a GST accountant should confirm this section before launch.

### 3.1 E-commerce rules (2026 amendment, in force from 1 January 2027)
- [ ] Show legal name, address, website, and customer care and grievance officer email, landline and mobile
- [ ] Acknowledge complaints within 48 hours, send the customer a copy of the recorded complaint, resolve within one month (simple form that emails a copy with a reference number; staff follow up by email, no ticketing system)
- [ ] Show the prior price (lowest in 30 days) with any reduced price
- [ ] Follow dark pattern guidelines, self-audit yearly, display the certificate
- [ ] Join the National Consumer Helpline convergence process
- [ ] Seller name on invoice in the same font size as the platform name
- [ ] Show country of origin, expiry, return and refund terms, delivery details and payment modes before purchase

### 3.2 Ayurvedic product claims
- [ ] No name, description, image or review may break the Drugs and Magic Remedies Act. Its list includes obesity, rheumatism, diabetes and blood pressure.
- [ ] Ortho Myline oil: do not suggest it treats rheumatism
- [ ] Teas: check for weight-loss or disease claims
- [ ] A named person approves each product before publishing

### 3.3 DPDP (most duties apply from 13 May 2027; build now)
- [ ] Plain notice at sign-up and checkout, with access in English or an Indian language listed in the Constitution
- [ ] Separate, unticked consent for analytics, with easy withdrawal
- [ ] Requests to view, correct or delete data, or to name a nominee, go to the grievance email and are handled by staff (no self-service page)
- [ ] 18+ declaration
- [ ] Keep order data and processing logs at least one year. Keep tax records for the period the accountant confirms. Define erasure for all other data.
- [ ] Breach: tell affected users and the Board without delay; detailed Board report within 72 hours
- [ ] Record data shared with Google (Firebase), Resend, Razorpay and the courier, and accept their data processing terms (including the Resend Data Processing Agreement)
- [ ] Resend's free plan keeps email data for only about 30 days. Record each email's message ID, type, time and delivery status in MongoDB / Pino logs, keep them at least one year, and back them up. Do not log email bodies.
- [ ] No product names in analytics or logs

### 3.4 CERT-In
- [ ] Report cyber incidents within 6 hours
- [ ] Keep server logs at least 180 days (the one-year DPDP period above covers this for personal-data logs)

### 3.5 GST
- [ ] Selling goods to other states generally requires GST registration whatever the turnover. **Pending client:** GSTIN.
- [ ] Sequential invoice numbers; credit notes for refunds

---

## 4. Execution Plan (6 Phases)

### Phase 1: Spec freeze and setup
1. Create the GitHub repository and Antigravity workspace (`AGENTS.md` + skill files).
2. Write `README.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `AUTH-RBAC.md`, `PAYMENTS.md`, `ORDER-INVENTORY.md`, `SECURITY.md`, `TESTING.md`, `DEPLOYMENT.md`, `COMPLIANCE.md`, `INCIDENT-RESPONSE.md`.
3. Provision the VPS: Node.js LTS, Nginx with Brotli and SSL, MongoDB single-node Replica Set, Valkey.
4. Harden it: MongoDB and Valkey authentication, localhost only, SSH keys only, firewall, fail2ban, automatic OS updates.
5. Create a separate test environment with test keys.

### Phase 2: Catalog, admin and storefront
1. Schemas: categories, products (fields in 2.1), variants, batches, price history, coupons, delivery charges.
2. Admin CRUD, draft/approve/publish.
3. Image upload: check real file type and size, re-encode every image, reject SVG.
4. Storefront: mobile-first, skeleton loaders, empty and error states, zero layout shift, optimistic UI with rollback, debounced search, pagination, lazy-loaded WebP, indexed queries.
5. Cache public catalog reads in Valkey and clear on admin update.

### Phase 3: Login, security and RBAC
1. Firebase Google and email + password login; require email verification.
2. Server session with revocation on logout or staff removal; short expiry for staff.
3. Strict Zod schemas that reject unknown fields and wrong types; `mongoose.set('sanitizeFilter', true)`.
4. Rate limiting (including login), CSRF protection, strict CORS and CSP headers, secrets only on the server.
5. RBAC as in 2.5, with audit logs for privileged actions.
6. Notice, consent, simple complaint form and staff procedure for data requests (Section 3).

### Phase 4: Cart, checkout, payments and queues
1. Server pricing: status, stock and expiry check, sale price, coupon, delivery charge, GST split.
2. Reserve stock with an expiry time.
3. Create Razorpay orders on the server; verify signatures, amount and order ID.
4. Unique database index for idempotency; durable webhook inbox; atomic stock updates; immutable order snapshots.
5. Auto-refund late payments for sold-out items; daily Razorpay reconciliation.
6. BullMQ queues for email, invoices, webhooks and shipping, with a dead-letter queue, timeouts and circuit breakers.

### Phase 5: Shipping, tracking, returns and refunds
1. Courier integration: pincode check, shipment and AWB, tracking updates.
2. "My Orders" page and admin order screen (pack, ship, cancel, refund, resend email).
3. Cancellation, return inspection and restock, full or partial refunds with audit trail.

### Phase 6: Testing, observability and go-live
1. Pino logs with personal data redacted, including response times and errors.
2. Vitest: RBAC, session revocation, discounts, GST math, oversell, duplicate and late webhooks.
3. Playwright: end-to-end, responsive and accessibility.
4. Licence check of every dependency in CI, dependency and secret scanning (Dependabot, gitleaks), OWASP ZAP scan, internal security testing against ASVS Level 2.
5. Apply security patches within an agreed number of days.
6. Encrypted backups of database and images, with a copy off the VPS; test restores regularly.
7. Verify the domain in Resend (SPF, DKIM, DMARC) and test email delivery; `sitemap.xml`, `robots.txt`, metadata.
8. Live payment and shipping smoke tests, then client handover.

---

## 5. Skills Required

### A. Antigravity agent skills
1. `nextjs-mongoose-architecture`: App Router patterns, schemas, indexes, strict Zod validation.
2. `firebase-jwt-rbac`: Both login methods, revocable sessions, deny-by-default RBAC, CSRF, audit logs.
3. `commerce-pricing-gst-razorpay`: Paise math, discounts, price history, GST, idempotency, stock reservation, webhooks.
4. `valkey-bullmq-resilience`: Cache, rate limits, queues, timeouts, circuit breakers.
5. `storefront-ui-performance`: Motion, loaders, empty states, accessibility.
6. `testing-observability`: Vitest, Playwright, Pino.
7. `vps-nginx-deploy`: Nginx, SSL, hardening, backups, rollback.
8. `india-compliance`: The rules in Section 3.

### B. Developer / operator skills
- VPS management, firewall, backup restore checks
- Razorpay, courier, Firebase and Resend setup
- GST invoice verification
- Review of AI-generated login, permission and payment code

---

## 6. Pending Client Details

### A. Business, tax and legal
- [ ] Business type (proprietorship, partnership or company), registered name and address
- [ ] GSTIN, seller state, HSN code and GST % for each product
- [ ] Licence number for each of the 3 products, and whether each tea is an Ayurvedic medicine or an FSSAI food
- [ ] Grievance officer name, email, landline and mobile; customer care details and hours
- [ ] Approved text: About Us, Privacy Policy, Terms, Shipping, Cancellation / Return / Refund
- [ ] Person who approves product claims

### B. Decisions
- [ ] Sender address (`orders@drnambiars.com` proposed) and the Gmail address that receives replies and admin alerts
- [ ] Courier: Shiprocket or direct courier company
- [ ] Google Analytics and Search Console at launch: yes or no
- [ ] Accept the licence rule in Section 1
- [ ] Security patch time limit and backup frequency

### C. Design and governance
- [ ] Logo (SVG/PNG), colours, fonts, approved wireframes
- [ ] Number of design revision rounds
- [ ] Approval date for this scope version

### D. Accounts and access (client-owned)
- [ ] Super Admin Gmail; staff emails and roles; refund limits per role
- [ ] Razorpay (KYC done, test and live keys)
- [ ] Courier account and pickup address
- [ ] Google / Firebase project
- [ ] Resend account
- [ ] Domain and DNS access

### E. Product data (first 3 products)
- [ ] Names, SKUs, pack sizes, MRP, sale price, coupon setting, descriptions, stock, photos, ingredients, dosage, warnings, batch and expiry
