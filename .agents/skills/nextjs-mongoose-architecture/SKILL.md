---
name: nextjs-mongoose-architecture
description: Use when building Next.js App Router routes/server actions, Mongoose schemas and indexes, strict Zod validation, or secure image uploads for DrNambiarECommerce.
---

# Next.js & Mongoose Architecture

Source of truth: [docs/ARCHITECTURE.md](../../../docs/ARCHITECTURE.md), [docs/DATABASE.md](../../../docs/DATABASE.md), [docs/API.md](../../../docs/API.md).

## When to Use
- Creating or modifying App Router pages, route handlers, server actions, or data-access modules.
- Defining Mongoose schemas, compound/unique/TTL indexes, or MongoDB transactions.
- Adding Zod request/payload/env validation.
- Implementing product image upload and processing pipelines.

## Hard Rules
- Use **Next.js (App Router, latest stable release)** with strict TypeScript (`strict: true`, no `any`).
- Call `mongoose.set('sanitizeFilter', true)` during DB initialization before queries run.
- Use **strict Zod schemas** (`.strict()`) that reject unknown fields and wrong types at every API, server action, and webhook boundary.
- Keep database connections cached safely across hot reloads/invocations; target MongoDB Community Server **single-node Replica Set** so multi-document transactions work.
- All money fields are stored as **integer paise**.
- Enforce RBAC in every route handler, server action, and data function (see `firebase-jwt-rbac`).
- **Image uploads:** Check real file signature (magic bytes) and max size, **re-encode every image to WebP** via `sharp`, assign random UUID filenames, strip metadata, and **reject SVG**.
- Never expose Mongoose documents raw to client components; map through explicit DTOs.

## Recommended Patterns
- Keep Server Components as the default; push `'use client'` strictly to interactive leaves.
- Organize server code by domain (`catalog`, `auth`, `cart`, `orders`, `payments`, `shipping`, `emails`, `compliance`, `audit`).
- Use explicit projection and indexed queries for all list/search endpoints; paginate every listing.
- Store uploaded images under VPS storage served via Nginx (never execute uploads; set safe `Content-Type` and `X-Content-Type-Options: nosniff`).
- Wrap multi-step state mutations (order snapshot creation, atomic stock decrement, invoice sequence allocation) in MongoDB transactions using the Replica Set.

## Anti-Patterns
- Accepting unvalidated `req.json()` directly into Mongoose queries (`Model.find(body)` or `Model.updateOne(..., body)`).
- Using `Object.assign` or spreading raw input onto documents.
- Accepting SVG files or trusting the client-supplied `Content-Type` / file extension.
- Relying on Valkey for stock counts, prices, or order state.

## Verification Checklist
- [ ] `tsc --noEmit` passes with zero errors and no `any`.
- [ ] Every external endpoint/action validates input with `.strict()` Zod schema.
- [ ] `mongoose.set('sanitizeFilter', true)` is verified active.
- [ ] New queries are backed by explicit indexes documented in `docs/DATABASE.md`.
- [ ] Uploaded images are magic-byte checked, SVG-rejected, and re-encoded to WebP with UUID names.
- [ ] Licence check passes (only `MIT`/`Apache-2.0`/`BSD`/`ISC`, plus documented `SSPL`/`LGPL` exceptions).
