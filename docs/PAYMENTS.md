# Payments, Pricing, GST & Reconciliation

**Status:** Draft — Seller state, GSTIN, HSN codes, GST %, and refund role limits **Pending client** ([QUESTIONS.md](QUESTIONS.md))  
**Gateway:** Razorpay (prepaid only — **no Cash on Delivery**)

---

## 1. Money, Discounts & 30-Day Prior Price Rules

- **Paise-only server math:** Every monetary value is stored and computed on the server as an integer in **paise** (`₹1.00 = 100 paise`). Client-supplied amounts are ignored.
- **Discounts allowed (only two):**
  1. **MRP / Sale Price**
  2. **Coupon Codes**
- **Stacking rule:** Per-product boolean `allowCouponOnSale` controls whether a coupon may apply on top of a sale price.
- **No quantity-tier discounts** (out of scope).
- **Price history & 30-day rule:** Every change to MRP or sale price writes a row to `priceHistory`. Whenever a product is displayed at a reduced price, the storefront **must** also display the **lowest price of the previous 30 days**.

---

## 2. GST-Inclusive Tax Splitting

Prices shown to customers are **GST-inclusive**. The server derives taxable value and tax components per line item from the product's `gstPercent` (**Pending client** per product) and seller state (**Pending client**):

- **Total tax extraction (integer paise rounding rule finalized in Phase 4 unit tests):**  
  `taxablePaise = round(grossPaise * 100 / (100 + gstPercent))`  
  `totalTaxPaise = grossPaise - taxablePaise`
- **Intra-state supply** (customer shipping state === seller state):  
  `cgstPaise = floor(totalTaxPaise / 2)`, `sgstPaise = totalTaxPaise - cgstPaise`, `igstPaise = 0`
- **Inter-state supply** (customer shipping state !== seller state):  
  `cgstPaise = 0`, `sgstPaise = 0`, `igstPaise = totalTaxPaise`
- **Invoices & credit notes:**
  - Sequential GST invoice numbers generated atomically via MongoDB `counters`.
  - Full or partial refunds generate a linked **credit note**.
  - PDF rendered with `pdf-lib` using an **embedded font that prints `₹`**.
  - **Seller name** appears in the **same font size** as the platform name (2026 E-Commerce Rules).

---

## 3. Checkout, Stock Reservation & Razorpay Webhook Flow

```mermaid
sequenceDiagram
    participant Customer
    participant NextJS as Next.js Server
    participant Mongo as MongoDB (Replica Set)
    participant Razorpay
    participant BullMQ

    Customer->>NextJS: POST /api/checkout/initiate (18+ confirmed)
    NextJS->>Mongo: Check published, unexpired, in-stock; reserve stock w/ TTL
    NextJS->>NextJS: Compute paise totals, coupon, delivery, GST split
    NextJS->>Razorpay: Create Order (exact amount in paise, INR)
    Razorpay-->>NextJS: razorpay_order_id
    NextJS-->>Customer: Razorpay Checkout options

    Customer->>Razorpay: Complete prepaid payment
    Razorpay-->>Customer: payment_id, order_id, signature
    Customer->>NextJS: POST /api/checkout/verify
    NextJS->>NextJS: Verify HMAC signature, amount, currency, order_id

    Razorpay->>NextJS: POST /api/webhooks/razorpay (raw body)
    NextJS->>NextJS: Verify webhook HMAC signature
    NextJS->>Mongo: Insert into webhookEvents (unique provider+eventId)
    NextJS->>BullMQ: Enqueue webhook processing job
    NextJS-->>Razorpay: 200 OK

    BullMQ->>Mongo: Txn: check reservation & stock
    alt Stock available
        BullMQ->>Mongo: Decrement stockQty/reservedQty, create immutable order snapshot, allocate invoice seq
        BullMQ->>BullMQ: Enqueue invoice PDF + confirmation email + admin alert
    else Late payment & sold out
        BullMQ->>Razorpay: Trigger automatic full refund (idempotent)
        BullMQ->>Mongo: Record auto_refund in payments + auditLogs
        BullMQ->>BullMQ: Enqueue refund email + admin alert
    end
```

---

## 4. Idempotency & Integrity Safeguards

| Threat / Failure Mode | Defense |
| :--- | :--- |
| Double-charged / duplicate webhook | Unique index on `webhookEvents(provider, eventId)` and `payments(idempotencyKey)` / `payments(razorpayPaymentId)` |
| Client tampers with amount or status | Server creates Razorpay order in paise; server verifies HMAC signature + exact `amount` + `currency` + `razorpay_order_id` |
| Overselling last unit | Atomic conditional reservation + MongoDB Replica Set transaction on conversion |
| Late payment after reservation expiry | If stock is exhausted, automatic refund initiated via Razorpay API + customer/admin notified |
| Missed or delayed webhook | **Durable webhook inbox** + **daily Razorpay reconciliation job** comparing gateway payments/refunds against MongoDB ledger |
| Product edit alters past order | **Immutable order snapshots** in `orders` (title, HSN, GST %, batch, unit price, seller details) |
| Razorpay API outage | `AbortController` timeout + `opossum` circuit breaker; BullMQ retry + DLQ + admin alert |

---

## 5. Daily Reconciliation

A scheduled job runs once daily (exact time TBD in [QUESTIONS.md](QUESTIONS.md)) to:
1. Fetch previous day's Razorpay payments, captures, and refunds.
2. Reconcile against `orders` and `payments` in MongoDB by `razorpayOrderId` / `razorpayPaymentId`.
3. Flag discrepancies (missing orders, amount mismatches, stuck `captured` without order, stuck `refund` states).
4. Alert admin on any mismatch and store the reconciliation summary for `Finance/Refund Staff`.
