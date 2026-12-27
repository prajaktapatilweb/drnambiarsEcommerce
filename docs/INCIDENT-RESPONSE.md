# Incident Response & Operational Runbooks

**Status:** Draft — Escalation contacts & notification templates finalized prior to Phase 6 go-live (**Pending client** contacts)

---

## 1. Severity Classification

| Severity | Definition | Target Initial Response | Regulatory Clock |
| :--- | :--- | :--- | :--- |
| **SEV-1 (Critical)** | Confirmed/suspected personal data breach, compromised Super Admin/staff account, exposed secret/DB, or double-charge/payment corruption | Immediate | **CERT-In: 6 hours** (cyber incident); **DPDP: without delay** (users + Board) & **72 hours** (detailed Board report) |
| **SEV-2 (High)** | Storefront/checkout down, Razorpay webhooks stuck, failed deploy not rolled back, DB/Valkey outage | < 1 hour (best effort) | Assess if CERT-In applies |
| **SEV-3 (Medium)** | Resend quota hit / email backlog, courier API outage, reconciliation mismatch | Same business day | Internal review |
| **SEV-4 (Low)** | Minor UI defect, single failed email retry | Next business day | None |

---

## 2. Response Timeline

```mermaid
flowchart LR
    D["1. Detect & Triage"] --> C["2. Contain (Revoke / Isolate / Rollback)"]
    C --> N["3. Notify (CERT-In 6h / DPDP Board & Users 72h if applicable)"]
    N --> R["4. Recover & Verify Integrity"]
    R --> P["5. Post-Incident Review & Preventive Action"]
```

---

## 3. Statutory Reporting Checklists

### CERT-In (Within 6 Hours)
- [ ] Confirm incident type matches reportable cyber incidents
- [ ] Capture timestamps (UTC + IST), affected systems, indicators, and preserved server logs (≥ 180 days)
- [ ] Submit incident report via official CERT-In channel with operator/client sign-off
- [ ] Archive copy of report and reference ID

### DPDP Personal Data Breach
- [ ] Assess scope: what personal data, how many users, likely impact (remember: no passwords or email bodies are stored)
- [ ] Notify **affected users** and the **Data Protection Board** **without delay**
- [ ] Submit **detailed report** to the Data Protection Board within **72 hours**
- [ ] Log every notification sent and remedial step taken

---

## 4. Operational Runbooks

### 4.1 Compromised Staff / Admin Account
1. Remove/deactivate user role in `users` and immediately **revoke all MongoDB `sessions`** for that `userId`.
2. Instruct owner/staff to revoke active Google sessions and verify 2-Step Verification (2SV).
3. Review `auditLogs` for unauthorized price, coupon, order, refund, or role changes.
4. Rotate `JWT_SECRET` (forces global session re-login) if signing compromise is suspected.

### 4.2 Payment / Webhook Drift
1. Check `webhookEvents` for `failed` or stuck `received`/`queued` events and inspect BullMQ DLQ.
2. Verify Razorpay API status and circuit-breaker state (`opossum`).
3. Re-run reconciliation script for affected date range.
4. For confirmed late payments with sold-out stock, verify automatic refund record exists in `payments` and Razorpay dashboard.

### 4.3 Resend Quota Exhaustion / Email Failures
1. Confirm jobs are deferred in BullMQ (not dropped) and inspect `emailLogs` statuses.
2. Check SPF/DKIM/DMARC DNS health and Resend dashboard alerts.
3. If sustained traffic exceeds `100/day` or `3,000/month`, escalate to client to upgrade plan or switch provider via email adapter.

### 4.4 Bad Release / VPS or Database Outage
1. Confirm GitHub Actions auto-rollback ran; if not, reset to the previous known-good commit (`git reset --hard <PREV_SHA>`), run `npm ci && npm run build`, reload via `pm2 reload ecosystem.config.cjs`, and verify `/api/health`.
2. Check Nginx, PM2 processes (`pm2 status` / `pm2 logs`), MongoDB Replica Set status (`rs.status()`), Valkey status, and disk space.
3. If data corruption occurs, restore latest **encrypted off-VPS backup** to isolated instance, verify integrity, then promote.

---

## 5. Escalation Contacts (**Pending client**)

| Role | Name / Email / Phone | Status |
| :--- | :--- | :--- |
| Business Owner / Super Admin | TBD | **Pending client** |
| Grievance Officer | TBD | **Pending client** |
| Developer / On-Call Operator | Prajakta Patil (contact details TBD) | **Pending client** |
| Legal / Compliance Advisor | TBD | **Pending client** |
| GST Accountant | TBD | **Pending client** |

---

## 6. Post-Incident Review Template

- **Incident ID & Severity:**
- **Timeline (Detection → Containment → Resolution):**
- **Root Cause:**
- **Customer / Financial / Data Impact:**
- **Regulatory Notifications Sent (CERT-In / DPDP):**
- **Action Items (Owner + Due Date):**
