# Open Questions & Pending Client Details

This file tracks **every unresolved item** so nothing is silently assumed during development.  
Items from [Master_Plan.md](Master_Plan.md) Section 6 remain strictly **Pending client** until answered in writing.

---

## Settled Decisions (Phase 1 Alignment)

- **Next.js & Node.js LTS:** Use the **latest stable release** available at scaffolding/provisioning time.
- **Docs layout:** `docs/README.md` only in Phase 1 (keep root minimal aside from `AGENTS.md` and `.agents/` until Phase 2).
- **Docs style:** Concise operational specs with tables, Mermaid diagrams, and checklists.
- **Skills style:** Concise, actionable skills cross-referencing `docs/*.md` as the single source of truth.
- **Unconfirmed proposals:** Tagged `Draft — Pending client approval` instead of fabricated values.

---

## 1. Pending Client — Business, Tax & Legal (Master Plan §6A)

- [ ] Business type (proprietorship, partnership, or company), registered legal name, and registered address
- [ ] GSTIN, seller state, HSN code, and GST % for each of the 3 launch products
- [ ] Manufacturing / FSSAI licence number for each of the 3 products, and confirmation of whether each tea is an **Ayurvedic medicine** or an **FSSAI food**
- [ ] Grievance officer name, email, landline, and mobile; customer care contact details and support hours
- [ ] Approved legal/policy text: About Us, Privacy Policy, Terms, Shipping, Cancellation / Return / Refund
- [ ] **Named approver** who approves product copy/claims before a product can be published (Drugs and Magic Remedies Act compliance)
- [ ] Statutory **tax-record retention period** confirmed by the GST accountant

---

## 2. Pending Client — Decisions (Master Plan §6B)

- [ ] Sender email address (`orders@drnambiars.com` proposed) and the Gmail address that receives replies and admin alerts
- [ ] Courier choice: **Shiprocket** or one courier company directly
- [ ] **Google Analytics** and **Search Console** at launch: yes or no
- [ ] Written acceptance of the **permissive-licence rule** with the 2 documented exceptions (MongoDB Server `SSPL`, `libvips`/`sharp` `LGPL`)
- [ ] **Security patch time limit** (SLA) and **backup frequency** (plus off-VPS backup storage provider)

---

## 3. Pending Client — Design & Governance (Master Plan §6C)

- [ ] Logo (SVG/PNG), brand colours, fonts, and approved wireframes
- [ ] Number of design revision rounds
- [ ] Formal approval date for this scope version

---

## 4. Pending Client — Accounts & Access (Client-Owned, Master Plan §6D)

- [ ] Super Admin Gmail address; staff emails and assigned roles; **refund amount limits per role**
- [ ] Razorpay account (KYC completed, test and live keys)
- [ ] Courier account and warehouse pickup address
- [ ] Google / Firebase project
- [ ] Resend account (and domain verification access)
- [ ] Domain and DNS access (`drnambiars.com`)

---

## 5. Pending Client — First 3 Products Data (Master Plan §6E)

For *Ortho Myline* oil, *Detox Tea*, and the second tea:
- [ ] Exact names, SKUs, pack sizes / variants
- [ ] MRP, sale price, and `allowCouponOnSale` setting
- [ ] Approved descriptions (free of prohibited health claims)
- [ ] Initial stock quantities and low-stock alert thresholds
- [ ] Product photos (non-SVG high-res originals for WebP conversion)
- [ ] Ingredients with quantities, dosage, warnings
- [ ] Batch numbers, manufacturing dates, and expiry / best-before dates

---

## 6. Engineering / Spec Clarifications (Unconfirmed — Not Assumed)

These items are **not** finalised in `Master_Plan.md` and should be confirmed before or during their target phase:

| # | Item | Target Phase | Status |
| :-: | :--- | :--- | :--- |
| E1 | Package manager choice (`pnpm` vs `npm`) | Phase 2 | Unconfirmed |
| E2 | Process supervisor on VPS | Phase 1 Step 3 / Phase 6 | **Settled:** Native **PM2** (`ecosystem.config.cjs`, `pm2 save`, `pm2 startup`) |
| E3 | Exact **staff session TTL** and **customer session TTL** | Phase 3 | Unconfirmed |
| E4 | Exact **stock reservation TTL** (minutes) | Phase 4 | Unconfirmed |
| E5 | Exact **Valkey cache TTL** per catalog endpoint | Phase 2 | Unconfirmed |
| E6 | BullMQ **retry count, backoff, and DLQ retention** rules | Phase 4 | Unconfirmed |
| E7 | Daily **Razorpay reconciliation run time** (IST) | Phase 4 | Unconfirmed |
| E8 | Customer **cancellation window** & **return window** (depends on approved policy copy) | Phase 5 | Pending client policy |
| E9 | Incident escalation contacts (on-call operator, legal advisor, GST accountant) | Phase 6 | Pending client |
| E10 | Which Scheduled Indian language(s) (in addition to English) will be offered for the DPDP privacy notice | Phase 3 / 6 | Unconfirmed |
| E11 | Whether `Store Admin` may also hold the named product-approver permission | Phase 2 / 3 | Pending client |
| E12 | Recovery procedure if the sole `Super Admin` loses access to their Google account | Phase 3 | Unconfirmed |
