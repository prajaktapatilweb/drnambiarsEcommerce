---
name: india-compliance
description: Use when building or reviewing legal pages, Ayurvedic product claims, 30-day pricing display, DPDP notices/consent/retention, complaint handling, CERT-In logging/reporting, or GST invoices.
---

# India Legal & Regulatory Compliance

Source of truth: [docs/COMPLIANCE.md](../../../docs/COMPLIANCE.md), [docs/INCIDENT-RESPONSE.md](../../../docs/INCIDENT-RESPONSE.md), [docs/QUESTIONS.md](../../../docs/QUESTIONS.md).

> **Note:** A qualified lawyer and GST accountant must confirm compliance details before launch.

## When to Use
- Creating or editing product copy, titles, images, reviews, legal pages, or checkout disclosures.
- Implementing privacy notices, analytics consent, 18+ confirmation, or complaint (grievance) forms.
- Configuring log/data retention, email metadata logging, or erasure procedures.
- Designing GST invoices, credit notes, or breach/cyber-incident response runbooks.

## Hard Rules
### 1. Consumer Protection E-Commerce Rules (2026 amendment, in force 1 Jan 2027)
- Display legal name, registered address, website, customer care & grievance officer email, landline, and mobile (**Pending client**).
- Complaint form generates a reference number and emails a copy to the customer; staff acknowledge within **48 hours** and resolve within **1 month** (no ticketing system).
- Display **lowest prior price of the previous 30 days** alongside any reduced price.
- Follow dark-pattern guidelines; yearly self-audit with certificate displayed.
- Join National Consumer Helpline (NCH) convergence process.
- Invoice seller name rendered in the **same font size** as the platform name.
- Before purchase, show country of origin, expiry / best-before, return/refund terms, delivery details, and payment modes.

### 2. Drugs and Magic Remedies Act (Ayurvedic claims)
- **No** product name, description, image, or review may make prohibited claims (including obesity, rheumatism, diabetes, blood pressure).
- *Ortho Myline* oil: must **not** suggest it treats rheumatism.
- Teas (including *Detox Tea*): review for weight-loss or disease claims.
- A **named approver** (**Pending client**) must approve every product before status becomes `published`.

### 3. DPDP Act (most duties apply 13 May 2027; build now)
- Plain privacy notice at sign-up and checkout, accessible in English or a Scheduled Indian language.
- **Separate, unticked consent** for analytics, with easy withdrawal.
- Requests to view, correct, delete data, or name a nominee go to the grievance email and are handled by staff (no self-service portal).
- Mandatory **18+ declaration** before checkout.
- Retain order data & processing logs **≥ 1 year**. Retain tax records for the period confirmed by the GST accountant (**Pending client**). Define erasure rules for all other data.
- Breach notification: inform affected users and the Data Protection Board **without delay**; detailed Board report within **72 hours**.
- Record data shared with processors (Google/Firebase, Resend, Razorpay, courier) and accept their DPAs (including Resend DPA).
- Log email metadata (message ID, type, time, delivery status) in MongoDB / Pino for **≥ 1 year** and back it up (Resend free plan retains ~30 days). **Never log email bodies.**
- **No product names in analytics or logs.**

### 4. CERT-In
- Report cyber incidents within **6 hours**.
- Retain server logs for **≥ 180 days** (covered by the 1-year DPDP retention for personal-data logs).

### 5. GST
- Inter-state sales generally require GST registration regardless of turnover (**Pending client**: GSTIN).
- Sequential invoice numbers; credit notes for refunds.

## Verification Checklist
- [ ] All prohibited claim terms reviewed for every product before publish.
- [ ] Reduced prices display 30-day lowest prior price.
- [ ] Analytics consent starts unticked and supports one-click withdrawal.
- [ ] Complaint form sends copy + reference number; 48h/1-month SLA documented.
- [ ] Email metadata stored ≥ 1 year without email bodies.
- [ ] No product names appear in analytics payloads or logs.
- [ ] Pending legal/tax values remain marked **Pending client** (never fabricated).
