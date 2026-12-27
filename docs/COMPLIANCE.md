# Legal & Regulatory Compliance Checklist

**Status:** Draft — **A qualified lawyer and GST accountant must confirm this section before launch.**  
**Source:** [Master_Plan.md](Master_Plan.md) Section 3  
**Unresolved Inputs:** All **Pending client** details are tracked in [QUESTIONS.md](QUESTIONS.md).

---

## 1. Consumer Protection E-Commerce Rules (2026 Amendment, in force 1 Jan 2027)

- [ ] Display legal name, registered address, website (`https://www.drnambiars.com/`), customer care email/landline/mobile/hours, and **grievance officer** name, email, landline, and mobile (**Pending client**)
- [ ] **Complaint (grievance) handling:** Simple web form that emails the customer a copy with a unique reference number; staff **acknowledge within 48 hours** and **resolve within 1 month** (follow-up by email; no ticketing system)
- [ ] **Prior price display:** Show the **lowest price of the previous 30 days** alongside any reduced price (backed by `priceHistory`)
- [ ] **Dark patterns:** Follow official dark-pattern guidelines; run a **yearly self-audit** and display the certificate
- [ ] **NCH:** Join the National Consumer Helpline convergence process
- [ ] **Invoice parity:** Render the **seller name on the invoice in the same font size** as the platform name
- [ ] **Pre-purchase disclosures:** Show country of origin, expiry / best-before date, return & refund terms, delivery details, and accepted payment modes before purchase

---

## 2. Drugs and Magic Remedies Act (Ayurvedic Product Claims)

- [ ] **Zero prohibited claims** in any product name, description, image, alt text, metadata, or review (list includes obesity, rheumatism, diabetes, blood pressure)
- [ ] ***Ortho Myline* oil:** Do **not** state or imply that it treats rheumatism
- [ ] **Teas (incl. *Detox Tea*):** Review copy and imagery for weight-loss or disease-treatment claims
- [ ] **Product approval gate:** A **named person** (**Pending client**) reviews and approves each product (`draft` → `approved`) before it can be `published`
- [ ] Classify each product accurately as **Ayurvedic medicine** or **FSSAI food** with its licence number (**Pending client**)

---

## 3. DPDP Act (Most Duties Apply 13 May 2027 — Build Now)

- [ ] **Privacy notice:** Plain-language notice at sign-up and checkout, accessible in English or a Scheduled Indian language
- [ ] **Analytics consent:** Separate, **unticked** checkbox/toggle for analytics (if GA is enabled — **Pending client**), with easy withdrawal
- [ ] **Data requests (DSAR):** Requests to view, correct, or delete personal data, or to name a nominee, go to the **grievance email** and are handled manually by staff (no self-service portal)
- [ ] **18+ declaration:** Mandatory confirmation at checkout that the customer is 18 years or older
- [ ] **Retention & erasure:**
  - Order data & processing logs: **≥ 1 year**
  - Tax / invoice records: period confirmed by **GST accountant** (**Pending client**)
  - Define erasure rules for all other personal data
- [ ] **Breach reporting:** Notify affected users and the Data Protection Board **without delay**; submit detailed Board report within **72 hours** ([INCIDENT-RESPONSE.md](INCIDENT-RESPONSE.md))
- [ ] **Data processors & DPAs:** Document personal data shared with **Google (Firebase)**, **Resend**, **Razorpay**, and the **courier**, and accept their data processing terms (**including the Resend Data Processing Agreement**)
- [ ] **Email metadata retention:** Resend free plan retains email data for only ~30 days. Record each email's `messageId`, type, timestamp, and delivery status in MongoDB (`emailLogs`) / Pino for **≥ 1 year** and back it up. **Do not log email bodies.**
- [ ] **No product names** in analytics events or logs

---

## 4. CERT-In Directions

- [ ] Report qualifying cyber incidents within **6 hours** ([INCIDENT-RESPONSE.md](INCIDENT-RESPONSE.md))
- [ ] Retain server logs for **≥ 180 days** (covered by the 1-year DPDP retention for personal-data logs)

---

## 5. GST Compliance

- [ ] Inter-state sale of goods generally requires GST registration regardless of turnover (**Pending client**: GSTIN & seller state)
- [ ] Product-level HSN code and GST % verified by accountant (**Pending client**)
- [ ] GST-inclusive pricing split accurately into `CGST + SGST` (intra-state) or `IGST` (inter-state)
- [ ] Sequential invoice numbers; **credit notes** issued for refunds
