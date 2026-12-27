---
name: valkey-bullmq-resilience
description: Use when configuring Valkey caching, rate limiting, BullMQ queues and dead-letter handling, timeouts, circuit breakers, or the provider-swappable email pipeline.
---

# Valkey, BullMQ & Resilience

Source of truth: [docs/ARCHITECTURE.md](../../../docs/ARCHITECTURE.md), [docs/ORDER-INVENTORY.md](../../../docs/ORDER-INVENTORY.md), [docs/DEPLOYMENT.md](../../../docs/DEPLOYMENT.md).

## When to Use
- Caching public catalog reads or invalidating cache keys on admin mutations.
- Applying rate limits (`rate-limiter-flexible`) to login, API, checkout, or complaint endpoints.
- Building BullMQ queues/workers for email, invoice PDF generation, webhook processing, or shipping sync.
- Wrapping external calls (Razorpay, Shiprocket/courier, Resend, Firebase) with timeouts and circuit breakers.

## Hard Rules
- **Valkey is never the source of truth** for stock, prices, orders, totals, or sessions (sessions are checked against MongoDB).
- Invalidate relevant Valkey catalog cache keys immediately whenever an admin creates, updates, approves, publishes, unpublishes, or alters pricing/stock on products or categories.
- **Rate limiting:** Protect login, signup, password reset, checkout, complaint form, and public search endpoints using `rate-limiter-flexible` backed by Valkey. Fail safely without exposing stack traces.
- **BullMQ queues:** Separate queues (or clearly named job types) for:
  - Transactional emails (Resend)
  - Invoice / credit note PDF generation
  - Durable webhook processing
  - Courier / shipping sync
- **Dead-letter queue (DLQ):** Failed jobs exceeding retry limits move to a DLQ and trigger an **admin alert**.
- **Resend free-tier throttling:** Respect `100 emails/day` and `3,000 emails/month` caps. When over the daily limit, **leave emails queued for retry** rather than dropping them. Alert admin on failures.
- **Email provider abstraction:** Keep email sending behind a clean interface so Resend can be swapped for another provider without touching business logic.
- **Resilience:** Wrap every outbound HTTP/SDK call with `AbortController` timeouts and `opossum` circuit breakers.
- **Email logging:** Persist message ID, email type, timestamp, and delivery status in MongoDB / Pino logs for ≥ 1 year. **Never log email bodies.**

## Anti-Patterns
- Calling Resend, Razorpay, or Shiprocket synchronously with no timeout in a user-facing request.
- Dropping emails silently when Resend returns a rate-limit error.
- Caching personalized cart/order/admin responses in shared Valkey keys.
- Reading stock availability for checkout exclusively from Valkey cache.

## Verification Checklist
- [ ] Valkey requires authentication and binds to `localhost` only.
- [ ] Admin product/price/stock changes invalidate public catalog cache keys.
- [ ] Login and sensitive endpoints enforce rate limits.
- [ ] Outbound external calls use `AbortController` timeouts and `opossum` circuit breakers.
- [ ] DLQ captures exhausted jobs and alerts admin; Resend quota exhaustion defers jobs.
