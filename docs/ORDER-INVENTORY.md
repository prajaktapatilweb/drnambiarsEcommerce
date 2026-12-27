# Orders, Inventory, Shipping & Transactional Emails

**Status:** Draft — Courier selection (Shiprocket vs direct courier) **Pending client** ([QUESTIONS.md](QUESTIONS.md))

---

## 1. Order Status State Machine

Customer **"My Orders"** displays the following statuses plus the courier tracking link:

```mermaid
stateDiagram-v2
    [*] --> paid: Payment verified & stock committed
    paid --> packed: Team packs order
    packed --> shipped: Courier pickup / AWB assigned
    shipped --> out_for_delivery: Courier update
    out_for_delivery --> delivered: Courier update

    paid --> cancelled: Cancel before ship
    packed --> cancelled: Cancel before ship
    cancelled --> refunded: Refund completed

    delivered --> returned: Return received & inspected
    returned --> refunded: Refund completed
    refunded --> [*]
```

- **Note:** Exact customer cancellation window, return eligibility window, and non-returnable product rules depend on the client-approved policy copy (**Pending client**).
- Dr. Nambiar's team packs orders; the courier delivers.

---

## 2. Cart Merge & Stock Lifecycle

1. **Guest browsing:** Guests can browse catalog, search, and read product details without logging in.
2. **Cart & checkout login gate:** Cart and checkout require a verified login. If a guest had local cart items, login triggers `POST /api/cart/merge`, re-validating every item's `published` status, batch stock, and expiry date on the server.
3. **Stock reservation:** Checkout initiation atomically reserves stock from unexpired, active batches with a TTL expiry (exact duration tracked in [QUESTIONS.md](QUESTIONS.md)).
4. **Expiry sweep:** A periodic job releases expired `active` reservations so stock returns to sellable inventory.
5. **Fulfilment decrement:** On verified payment commit, both `stockQty` and `reservedQty` decrement atomically inside a MongoDB transaction.
6. **Low-stock alert:** When available stock (`stockQty - reservedQty`) drops at or below `lowStockThreshold`, BullMQ queues a **low-stock alert** email to admin.
7. **Cancel / Return restock:**
   - Pre-ship cancellation releases/restocks batch quantity inside a transaction with an audit entry.
   - Post-delivery return requires **staff inspection** (`return-inspect`) before deciding whether stock is sellable and restocked (damaged/opened consumables are **not** restocked).

---

## 3. Shipping & Courier Integration

- Designed behind a clean **courier adapter interface** (`checkPincode`, `createShipment`, `cancelShipment`, `getTracking`, `parseWebhook`) so **Shiprocket** or a direct courier (**Pending client**) can be wired without changing order logic.
- Wrapped with `AbortController` timeouts and `opossum` circuit breakers.
- Courier pickup address and account credentials are client-owned (**Pending client**).

---

## 4. Transactional Email Pipeline

All emails are queued through **BullMQ** and sent via **Resend** behind a **provider-swappable email interface** (`sendEmail`):
- **Proposed sender:** `orders@drnambiars.com` (**Pending client** confirmation)
- **Replies / admin alerts:** Client Gmail (**Pending client**)
- **Free tier limits:** `100 emails/day`, `3,000 emails/month` (needs verified domain with SPF, DKIM, DMARC).
- **Rate-limit handling:** If daily quota is reached, jobs **remain in the queue and retry** later — never silently dropped. Repeated failures move to the **dead-letter queue (DLQ)** and trigger an admin alert.
- **DPDP metadata logging:** Resend free plan retains email data for ~30 days only. Record `messageId`, `emailType`, timestamp, and delivery status in `emailLogs` (MongoDB) / Pino for **≥ 1 year** and back it up. **Never log email bodies.**

### Complete Email Trigger Matrix

| # | Email Type | Recipient | Trigger |
| :-: | :--- | :--- | :--- |
| 1 | Order confirmation | Customer | Order committed (`paid`) + invoice ready |
| 2 | Payment failed | Customer | Razorpay payment failure |
| 3 | Shipped | Customer | Order transitioned to `shipped` (includes AWB/tracking link) |
| 4 | Delivered | Customer | Order transitioned to `delivered` |
| 5 | Order cancelled | Customer | Order transitioned to `cancelled` |
| 6 | Return received | Customer | Returned parcel marked received at warehouse |
| 7 | Refund | Customer | Full/partial/auto-refund processed (+ credit note) |
| 8 | Complaint acknowledgement | Customer | Complaint form submitted (copy + reference number) |
| 9 | New-order alert | Admin | New order committed (`paid`) |
| 10 | Low-stock alert | Admin | Batch/SKU drops at or below threshold |

*(Resend email option also available on admin order screen for manual recovery.)*
