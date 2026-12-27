# Requirements Specification

**Status:** Draft — Pending client sign-off on Section 6 items ([QUESTIONS.md](QUESTIONS.md))  
**Source:** [Master_Plan.md](Master_Plan.md) Sections 0, 2, 3, 6

---

## 1. Launch Baseline

| Attribute | Value | Status |
| :--- | :--- | :--- |
| Brand / Domain | Dr. Nambiar’s eCommerce Website (`https://www.drnambiars.com/`) | Frozen |
| Project Type | New transactional online store (current site is informational only) | Frozen |
| Launch Catalog | 3 products made in India: 1 oil (*Ortho Myline*), 2 teas (incl. *Detox Tea*) | Frozen (details **Pending client**) |
| Manufacturer / Seller | Dr. Nambiar (legal entity type, registered name, address) | **Pending client** |
| Target Market | All of India | Frozen |
| Currency / Language | INR (₹) / English | Frozen |
| Customer Eligibility | 18 years and older only | Frozen |

---

## 2. In-Scope Functional Requirements

### FR-1: Public Storefront & Catalog
- Categories, debounced search, server-side pagination, and product detail pages.
- Mobile-first responsive layout, skeleton loaders, empty/error states, zero layout shift (CLS), lazy-loaded WebP images.
- Display pre-purchase disclosures: country of origin, expiry / best-before date, return/refund terms, delivery details, and accepted payment modes.
- When a product has a reduced price, display the **lowest price of the previous 30 days**.
- Guests may browse without signing in.

### FR-2: Dynamic Admin Catalog & Pricing Management
Admin manages products, prices, stock, batches, coupons, and delivery charges with these product fields:
- Product type: `Ayurvedic medicine` or `food` (**Pending client** per tea)
- Manufacturer, manufacturing licence or FSSAI licence number
- Ingredients with quantities, dosage, warnings
- Batch number, manufacturing date, expiry / best-before date
- Country of origin, HSN code, GST %
- Status workflow: `draft` → `approved` (by a named approver) → `published`
- `allowCouponOnSale` boolean flag per product
- Image upload (real file-type check, size check, WebP re-encode, random UUID name, reject SVG)
- Price history recording for every price change

### FR-3: Discounts, Pricing & Tax
- Allowed discounts only: **MRP / Sale Price** and **Coupon Codes**.
- Server calculates all money in **integer paise**.
- Prices are **GST-inclusive**; server splits into `CGST + SGST` (intra-state) or `IGST` (inter-state).

### FR-4: Authentication, RBAC & Sessions
- Customers: Firebase Google sign-in **and** email + password (email verification required).
- Owner & staff: Google sign-in only, with 2-Step Verification turned on.
- Revocable server-side sessions (HS256 JWT in `HttpOnly`, `Secure`, `SameSite=Lax` cookie + MongoDB record).
- Roles: `Super Admin` (owner email in `.env`), `Store Admin`, `Catalog Manager`, `Order/Shipping Staff`, `Finance/Refund Staff`, `Support Staff`, `Customer`. Deny by default.

### FR-5: Cart, Checkout & Payments
- Cart and checkout require login; guest cart merges on login.
- Customer must confirm **18 years or older** at checkout.
- Prepaid checkout only through **Razorpay** (no COD).
- Stock reservation with expiry, idempotent order/webhook handling, atomic stock updates, immutable order snapshots, late-payment auto-refund for sold-out items, daily reconciliation.
- GST-inclusive sequential invoice PDF (`pdf-lib` with ₹ font) and credit notes for refunds.

### FR-6: Orders, Shipping, Returns & Refunds
- Customer **"My Orders"** tracking showing: `paid`, `packed`, `shipped`, `out for delivery`, `delivered`, `cancelled`, `returned`, `refunded`, plus courier tracking link.
- Admin order management: pack, ship (AWB), cancel, return inspection & restock, full/partial refund (with audit trail), resend email.
- Dr. Nambiar’s team packs; courier delivers (**Pending client**: Shiprocket vs direct courier).

### FR-7: Transactional Emails
Queued through BullMQ and sent via **Resend** (free tier: 100/day, 3,000/month) with provider-swappable abstraction:
1. Order confirmation
2. Payment failed
3. Shipped
4. Delivered
5. Order cancelled
6. Return received
7. Refund
8. Complaint acknowledgement
9. New-order alert (admin)
10. Low-stock alert (admin)

Emails exceeding the daily quota remain queued and retry; admin is alerted on failures. Email metadata (not body) is logged for ≥ 1 year.

### FR-8: Complaint (Grievance) Handling & Legal Pages
- Simple complaint form that generates a reference number, emails a copy to the customer, and notifies grievance staff (48h ack, 1-month resolution; follow-up by email, no ticketing system).
- Legal & policy pages: About Us, Privacy Policy, Terms, Shipping, Cancellation/Return/Refund (**Pending client** approved copy).
- Privacy notice at sign-up and checkout; separate unticked analytics consent with easy withdrawal.
- Data requests (access, correction, deletion, nominee) handled via grievance email by staff (no self-service portal).

---

## 3. Non-Functional Requirements

| Category | Requirement |
| :--- | :--- |
| **Security** | OWASP ASVS Level 2 used as internal checklist; OWASP ZAP scan & internal security testing pre-launch |
| **Performance** | Debounced search, server pagination, indexed MongoDB queries, Valkey cache for public catalog reads, WebP lazy loading, Brotli compression, zero CLS |
| **Accessibility** | Semantic HTML, keyboard navigation, focus states, color contrast, `prefers-reduced-motion` |
| **Reliability** | Single-node MongoDB Replica Set (transactions), durable webhook inbox, BullMQ DLQ, `opossum` circuit breakers, `AbortController` timeouts, health-check auto-rollback |
| **Observability** | Pino structured logs (response times & errors; PII, email bodies, product names redacted) |
| **Compliance** | Consumer Protection E-Commerce Rules (2026 amendment), Drugs & Magic Remedies Act, DPDP Act, CERT-In, GST |
| **Licences** | Free permissive licences (`MIT`, `Apache-2.0`, `BSD`, `ISC`) + 2 documented exceptions (MongoDB Server `SSPL`, `libvips`/`sharp` `LGPL`) |

---

## 4. Explicitly Out of Scope

- Cash on Delivery (COD)
- Quantity-tier / bulk-tier discounts
- Marketing / promotional email campaigns
- Ticketing system for complaints
- Self-service DSAR (data view/edit/delete/nominee) portal
- Phone OTP login and email-link (magic link) login
- External penetration testing
- Load balancer / multi-node cluster at launch

---

## 5. Pending Client Dependencies

See [QUESTIONS.md](QUESTIONS.md) for the complete checklist covering business/legal entity, GSTIN/HSN/GST %, licences, grievance officer contacts, approved policy copy, product approver, email addresses, courier choice, analytics choice, licence rule acceptance, patch SLA, backup frequency, branding/design, accounts, and first 3 products' data.
