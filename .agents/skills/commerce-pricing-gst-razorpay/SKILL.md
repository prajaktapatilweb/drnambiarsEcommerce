---
name: commerce-pricing-gst-razorpay
description: Use when implementing pricing, discounts, 30-day price history, GST-inclusive tax splitting, stock reservation, Razorpay checkout/webhooks, idempotency, refunds, or invoices.
---

# Commerce Pricing, GST & Razorpay

Source of truth: [docs/PAYMENTS.md](../../../docs/PAYMENTS.md), [docs/ORDER-INVENTORY.md](../../../docs/ORDER-INVENTORY.md), [docs/DATABASE.md](../../../docs/DATABASE.md).

## When to Use
- Calculating cart/checkout totals, discounts, coupons, delivery charges, or GST splits.
- Recording price history and computing the 30-day lowest prior price.
- Reserving/decrementing/restocking inventory or batches.
- Integrating Razorpay orders, checkout verification, webhooks, refunds, or daily reconciliation.
- Generating sequential GST invoices or credit notes (`pdf-lib` with embedded ₹ font).

## Hard Rules
- **Paise-only server math:** All money is integer paise on the server (`Math.round` prohibited on untrusted floats; store/read integers directly).
- **GST-inclusive pricing:** Server splits tax into `CGST + SGST` (intra-state) or `IGST` (inter-state) based on seller state (**Pending client**) and customer shipping state.
- **Discounts:** Only **MRP / Sale Price** and **Coupon Codes**. Respect per-product `allowCouponOnSale`. No quantity-tier discounts.
- **30-day prior price:** Persist every price change in `priceHistory`. Whenever displaying a reduced price, also show the lowest price of the previous 30 days.
- **Prepaid only:** Razorpay hosted checkout. **No COD.**
- **Checkout eligibility:** Product must be `published`, in stock, and unexpired; customer must be logged in and confirm **18+**.
- **Stock reservation:** Reserve stock atomically with an expiry time before payment capture. Release expired reservations cleanly.
- **Razorpay verification:** Create orders on the server. Verify HMAC signature, exact amount (in paise), currency (`INR`), and `razorpay_order_id` before marking paid.
- **Idempotency & webhooks:**
  - Use unique database indexes to guarantee idempotent order/payment/refund handling.
  - Persist incoming webhooks to a **durable webhook inbox** before ack/processing; process asynchronously via BullMQ.
  - Use atomic conditional stock updates and **immutable order snapshots** (line items, HSN, GST %, price, seller details, invoice number).
- **Late payments:** If payment captures after reservation expiry and stock is sold out, trigger an **automatic refund** and notify customer + admin.
- **Reconciliation:** Run a daily job comparing Razorpay settlements/payments against MongoDB orders/refunds and alert on drift.
- **Invoices & credit notes:** Sequential invoice numbers; credit notes for refunds; seller name in the same font size as platform name; embed a font supporting `₹`.

## Anti-Patterns
- Accepting totals, GST amounts, discounts, or payment status from client requests.
- Marking an order paid from a client redirect callback without server signature + amount verification.
- Skipping the durable webhook inbox or relying on Valkey for stock locking.
- Mutating historic order items when a product price/name/HSN changes later.

## Verification Checklist
- [ ] All monetary fields and calculations are integer paise.
- [ ] Intra-state (`CGST + SGST`) and inter-state (`IGST`) splits sum accurately to total tax.
- [ ] Duplicate and out-of-order webhooks are safely deduplicated via unique index.
- [ ] Concurrent checkout attempts cannot oversell the last unit.
- [ ] Late payment on sold-out stock triggers auto-refund flow.
- [ ] PDF invoice renders `₹` cleanly and matches seller/GST rules.
