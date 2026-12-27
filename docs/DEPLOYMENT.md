# Deployment, Infrastructure & Hardening Guide

**Status:** Draft — To be executed in **Phase 1 Steps 3–5** (VPS provisioning) and **Phase 6** (go-live)  
**Hosting:** Single VPS in an **Indian region** (Ubuntu LTS + Nginx + Brotli + SSL). **No load balancer at launch.**  
**Runtime:** Latest stable **Node.js LTS**

---

## 1. Environment Separation

| Environment | Purpose | Keys & Services |
| :--- | :--- | :--- |
| **Test / Staging** | QA, Playwright, OWASP ZAP, webhook tests | Separate DB/Valkey; **test-only** Razorpay, courier, Firebase & Resend credentials |
| **Production** | Live customer traffic (`www.drnambiars.com`) | Isolated VPS/instance DB & Valkey; client-owned **live** credentials; never shared with test |

---

## 2. VPS Hardening Checklist (Phase 1 Steps 3–4)

- [ ] Provision Ubuntu LTS VPS in an **Indian region**
- [ ] Create non-root deploy/app user; disable root SSH login
- [ ] Configure **SSH key-only** authentication (disable password login)
- [ ] Enable host **firewall** (UFW): allow only `80/tcp`, `443/tcp`, and SSH port; block `27017` and `6379`
- [ ] Install & enable **fail2ban**
- [ ] Enable **automatic OS security updates** (`unattended-upgrades`)
- [ ] Install **latest stable Node.js LTS**
- [ ] Install **MongoDB Community Server** configured as a **single-node Replica Set** (`rs0`), **authentication enabled**, bound strictly to `127.0.0.1`
- [ ] Install **Valkey**, **authentication enabled**, bound strictly to `127.0.0.1`
- [ ] Install **Nginx** with **Brotli** compression and **SSL/TLS** (e.g. Let's Encrypt auto-renew)
- [ ] Configure Nginx `/uploads/` as read-only static media with `X-Content-Type-Options: nosniff` (no script execution)
- [ ] Configure **PM2** using [../ecosystem.config.cjs](../ecosystem.config.cjs) to manage the Next.js server and (from Phase 4) BullMQ worker processes, then run `pm2 save` and `pm2 startup`

---

## 3. CI/CD & Auto-Rollback (GitHub Actions + `git pull` + PM2)

Native Ubuntu LTS deployment executed over SSH after CI checks pass (type check, lint, tests, licence audit, `gitleaks`, build):

1. Record the current Git commit SHA before pulling (`PREV_SHA=$(git rev-parse HEAD)`).
2. Pull latest release: `git pull` (fast-forward only on the target branch).
3. Install dependencies cleanly: `npm ci`.
4. Build production bundle: `npm run build`.
5. Reload processes gracefully with zero downtime: `pm2 reload ecosystem.config.cjs` (managing Next.js and BullMQ worker processes, previously persisted via `pm2 save` and `pm2 startup`).
6. Poll `http://127.0.0.1:3000/api/health` (verifies app liveness, MongoDB connectivity, and Valkey connectivity).
7. **Auto-rollback on failure:** If `/api/health` fails within the timeout:
   - Reset to the recorded commit: `git reset --hard "$PREV_SHA"`
   - Reinstall & rebuild: `npm ci && npm run build`
   - Reload previous release: `pm2 reload ecosystem.config.cjs`
   - Verify `/api/health` again and alert admin.

---

## 4. Encrypted Off-VPS Backups & Restore Drills

- **Scope:** Both **MongoDB** (including orders, invoices, `emailLogs`, `auditLogs`, `priceHistory`) and **uploaded WebP images**.
- **Encryption:** Encrypt backups before leaving the VPS (keys stored securely outside the VPS).
- **Off-site copy:** Store encrypted backups in off-VPS storage (**Pending client**: provider & backup frequency).
- **Restore drills:** Perform and document periodic restore tests into an isolated environment to confirm backups are readable and complete.
- **Security patch SLA:** Apply critical/high security patches within the agreed window (**Pending client**).

---

## 5. Environment Variable Inventory (Names Only — No Values)

```text
# Server & Auth
NODE_ENV
APP_URL
MONGODB_URI
VALKEY_URL
JWT_SECRET
SUPER_ADMIN_EMAIL
FIREBASE_PROJECT_ID
FIREBASE_CLIENT_EMAIL
FIREBASE_PRIVATE_KEY

# Public Client Config (non-secret only)
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_RAZORPAY_KEY_ID

# Payments, Shipping & Email (server-only)
RAZORPAY_KEY_ID
RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET
SHIPROCKET_EMAIL / COURIER_API_KEY
SHIPROCKET_PASSWORD / COURIER_WEBHOOK_SECRET
RESEND_API_KEY
EMAIL_FROM_ADDRESS
ADMIN_ALERT_EMAIL
GRIEVANCE_EMAIL

# Optional Analytics (only if client approves)
NEXT_PUBLIC_GA_MEASUREMENT_ID
```

> **Rule:** Never commit `.env` files or paste live secrets into documentation, chat, or source code.
