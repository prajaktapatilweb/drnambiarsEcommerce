---
name: vps-nginx-deploy
description: Use when provisioning or hardening the single Indian-region VPS, configuring native Nginx/Brotli/SSL, MongoDB Replica Set, Valkey, git pull + PM2 deployments, auto-rollback, or encrypted off-VPS backups.
---

# VPS, Nginx & Deployment

Source of truth: [docs/DEPLOYMENT.md](../../../docs/DEPLOYMENT.md), [docs/INCIDENT-RESPONSE.md](../../../docs/INCIDENT-RESPONSE.md), [docs/SECURITY.md](../../../docs/SECURITY.md).

## When to Use
- Provisioning or hardening the Ubuntu LTS VPS in an Indian region.
- Configuring Nginx reverse proxy, Brotli compression, SSL/TLS, security headers, or static media serving.
- Setting up MongoDB single-node Replica Set or Valkey authentication.
- Setting up GitHub Actions SSH deployments using `git pull` → `npm ci` → `npm run build` → `pm2 reload ecosystem.config.cjs` with health-check auto-rollback.
- Setting up encrypted off-VPS backups and restore drills.

## Hard Rules
- **Single VPS (Indian region):** Ubuntu LTS, **latest stable Node.js LTS**, Nginx + Brotli + SSL/TLS. No load balancer at launch.
- **Database & cache isolation:**
  - MongoDB Community Server configured as a **single-node Replica Set** (required for transactions), **auth enabled**, bound to `localhost` only.
  - Valkey with **auth enabled**, bound to `localhost` only.
- **OS hardening:** SSH keys only (disable password login & root SSH), firewall allowing only required public ports (`80`, `443`, SSH), `fail2ban`, automatic OS security updates.
- **Separate environments:** Strict separation between test (test API keys, separate DB/Valkey) and production.
- **CI/CD & rollback (native `git pull` + PM2):** GitHub Actions deploys over SSH only after CI passes:
  1. Record previous Git commit SHA before pulling.
  2. Run `git pull` → `npm ci` → `npm run build` → `pm2 reload ecosystem.config.cjs` (with `pm2 save` and `pm2 startup` configured on the VPS for Next.js and BullMQ worker processes).
  3. Poll `/api/health`; if it fails, reset to the previous Git commit SHA, run `npm ci && npm run build`, and `pm2 reload ecosystem.config.cjs`.
- **Backups:** Encrypted backups of **both MongoDB and uploaded images**, copied **off the VPS** on an agreed schedule (**Pending client**: backup frequency). Test restores regularly and document results.
- **Patch SLA:** Apply security patches within the client-agreed window (**Pending client**).
- **Resend DNS:** Verify SPF, DKIM, and DMARC records for the sending domain before launch.
- **Secrets:** Never commit `.env` files or private keys to Git. Store production secrets securely on the server / GitHub Environment secrets.

## Anti-Patterns
- Exposing MongoDB (`27017`) or Valkey (`6379`) to the public internet.
- Using password-based SSH or running the Node.js app process as `root`.
- Storing backups only on the same VPS disk with no encryption or off-site copy.
- Sharing live Razorpay/Resend/Shiprocket keys with the test environment.

## Verification Checklist
- [ ] Only ports `80`, `443`, and hardened SSH are externally reachable.
- [ ] MongoDB Replica Set status healthy; auth required; localhost only.
- [ ] Valkey auth required; localhost only.
- [ ] Nginx serves HTTPS with Brotli, HSTS/CSP headers, and safe media headers.
- [ ] Health-check auto-rollback tested on a staging/test deploy.
- [ ] Encrypted off-VPS backup created and a restore drill verified.
