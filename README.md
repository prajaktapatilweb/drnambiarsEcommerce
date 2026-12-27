# Dr. Nambiar’s eCommerce Website (`DrNambiarECommerce`)

Official online store build for `https://www.drnambiars.com/`.  
See [AGENTS.md](AGENTS.md) for global constraints and [docs/README.md](docs/README.md) for the full Phase 1 specification suite.

---

## Local Development (Native Setup)

This project uses **native local installations** (no container runtime required).

### Prerequisites
- **Node.js** (latest stable LTS) & **npm**
- **MongoDB Community Server** configured as a **single-node Replica Set** (`rs0`), bound to `127.0.0.1:27017`
- **Valkey** (or wire-compatible Redis) bound to `127.0.0.1:6379` with password auth enabled

### Setup Steps
1. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and set local values (never commit `.env*` files):
   - `MONGODB_URI=mongodb://127.0.0.1:27017/drnambiar?replicaSet=rs0`
   - `VALKEY_URL=redis://:<password>@127.0.0.1:6379`
2. **Start native MongoDB Replica Set (`rs0`)** and initialize once via `mongosh`:
   ```js
   rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] })
   ```
3. **Start native Valkey** with authentication enabled on `127.0.0.1:6379`.
4. **Install dependencies and run:**
   ```bash
   npm ci
   npm run dev
   ```
5. **Verify health check:** Open `http://localhost:3000/api/health` and confirm both `mongodb` and `valkey` report `"up"`.

---

## Production Deployment Summary

Native Ubuntu LTS VPS with **Nginx** (reverse proxy + Brotli + SSL), **MongoDB Community Server** (single-node Replica Set, auth, localhost-only), **Valkey** (auth, localhost-only), and **PM2** ([ecosystem.config.cjs](ecosystem.config.cjs)).

Deploy flow: `git pull` → `npm ci` → `npm run build` → `pm2 reload ecosystem.config.cjs`.  
Full instructions and auto-rollback flow: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production Next.js app |
| `npm run start` | Start Next.js production server |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
