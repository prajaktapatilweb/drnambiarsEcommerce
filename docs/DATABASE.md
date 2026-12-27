# Database Design (MongoDB Community Server)

**Status:** Draft — Exact field types & values refined in Phase 2 once client product/tax data is received  
**Engine:** MongoDB Community Server (single-node **Replica Set** for ACID multi-document transactions), auth enabled, localhost-only  
**ODM & Validation:** Mongoose (`mongoose.set('sanitizeFilter', true)`) + strict Zod at boundaries

---

## 1. Global Data Rules

- **All money fields end in `Paise`** and are stored as non-negative **integers** (e.g. `49900` = ₹499.00).
- **Immutable snapshots:** Order line items, seller details, GST rates/splits, HSN codes, and invoice fields are copied at purchase time so later catalog edits never alter history.
- **Soft governance, explicit retention:** Do not hard-delete orders, invoices, credit notes, audit logs, or email metadata logs within their statutory retention windows (≥ 1 year for DPDP order/processing/email-metadata logs; tax records period **Pending client** GST accountant).
- **No passwords stored:** Firebase Auth manages password hashes; `users` stores `firebaseUid` only.
- **No email bodies stored** in `emailLogs` (metadata only).

---

## 2. Collection Inventory & Key Indexes

| Collection | Purpose | Key Fields (Summary) | Required Indexes |
| :--- | :--- | :--- | :--- |
| `users` | Customer & staff accounts | `firebaseUid`, `email`, `emailVerified`, `provider` (`google`/`password`), `role`, `isActive`, `name`, `phone`, `createdAt`, `updatedAt` | Unique: `firebaseUid`, `email`; Index: `role` |
| `sessions` | Revocable server sessions | `sessionId` (jti), `userId`, `role`, `provider`, `createdAt`, `expiresAt`, `revokedAt`, `revokedReason`, `ipHash`, `userAgent` | Unique: `sessionId`; Index: `userId`, TTL on `expiresAt` |
| `categories` | Product taxonomy | `slug`, `name`, `description`, `sortOrder`, `isActive` | Unique: `slug`; Index: `isActive + sortOrder` |
| `products` | Dynamic catalog & compliance metadata | `slug`, `categoryId`, `sku`, `name`, `productType` (`ayurvedic_medicine`/`food`), `status` (`draft`/`approved`/`published`), `approvedBy`, `approvedAt`, `manufacturer`, `licenceNumber`, `ingredients[]` (name + qty), `dosage`, `warnings`, `countryOfOrigin`, `hsnCode`, `gstPercent`, `mrpPaise`, `salePricePaise`, `allowCouponOnSale`, `images[]` (UUID WebP paths, alt text), `isActive` | Unique: `slug`, `sku`; Index: `status + categoryId`, text/search index on `name` + `sku` |
| `productVariants` | Pack sizes / SKUs per product | `productId`, `sku`, `label`, `mrpPaise`, `salePricePaise`, `weightGrams`, `isActive` | Unique: `sku`; Index: `productId + isActive` |
| `batches` | Batch-level stock & expiry | `productId`, `variantId`, `batchNumber`, `mfgDate`, `expiryDate`, `stockQty`, `reservedQty`, `lowStockThreshold`, `isActive` | Unique: `variantId + batchNumber`; Index: `expiryDate`, `productId + isActive` |
| `priceHistory` | Price change log (30-day rule) | `productId`, `variantId`, `mrpPaise`, `salePricePaise`, `effectivePricePaise`, `changedBy`, `changedAt` | Compound: `variantId + changedAt DESC` |
| `coupons` | Coupon codes | `code` (uppercase), `type` (`flat_paise`/`percent`), `value`, `minOrderPaise`, `maxDiscountPaise`, `startsAt`, `endsAt`, `usageLimit`, `usedCount`, `perUserLimit`, `isActive` | Unique: `code`; Index: `isActive + startsAt + endsAt` |
| `deliveryCharges` | Shipping fee rules | `zone`/`state`/`pincodeRange`, `feePaise`, `freeAbovePaise`, `isActive`, `updatedBy` | Index: `isActive + zone` |
| `carts` | Logged-in customer cart | `userId`, `items[]` (`variantId`, `qty`), `couponCode`, `updatedAt` | Unique: `userId` |
| `stockReservations` | Temporary checkout holds | `orderDraftId`/`checkoutId`, `userId`, `items[]` (`batchId`, `variantId`, `qty`), `status` (`active`/`converted`/`released`/`expired`), `expiresAt` | Index: `status + expiresAt`, `userId` |
| `orders` | Immutable order snapshots | `orderNumber`, `userId`, `status`, `currency` (`INR`), `items[]` (snapshot: `productId`, `variantId`, `sku`, `title`, `hsnCode`, `gstPercent`, `batchNumber`, `unitMrpPaise`, `unitPricePaise`, `qty`, `taxablePaise`, `cgstPaise`, `sgstPaise`, `igstPaise`, `lineTotalPaise`), `subtotalPaise`, `discountPaise`, `couponCode`, `deliveryFeePaise`, `totalTaxPaise`, `grandTotalPaise`, `shippingAddressSnapshot`, `sellerSnapshot`, `isAdultConfirmed` (`true`), `razorpayOrderId`, `razorpayPaymentId`, `shipment` (`provider`, `awb`, `trackingUrl`, `status`), `invoiceNumber`, `createdAt`, `updatedAt` | Unique: `orderNumber`, `razorpayOrderId` (sparse), `invoiceNumber` (sparse); Index: `userId + createdAt DESC`, `status + createdAt DESC` |
| `webhookEvents` | Durable webhook inbox | `provider` (`razorpay`/`courier`), `eventId`, `eventType`, `payload`, `signatureValid`, `status` (`received`/`queued`/`processed`/`failed`), `attempts`, `lastError`, `receivedAt`, `processedAt` | Unique: `provider + eventId` (idempotency); Index: `status + receivedAt` |
| `payments` | Payment & refund ledger | `orderId`, `razorpayOrderId`, `razorpayPaymentId`, `type` (`payment`/`refund`/`auto_refund`), `amountPaise`, `status`, `reason`, `idempotencyKey`, `initiatedBy`, `createdAt` | Unique: `idempotencyKey`, `razorpayPaymentId` (for `type=payment`); Index: `orderId + createdAt` |
| `invoices` | Sequential GST invoice & credit note records | `number` (sequential), `type` (`invoice`/`credit_note`), `orderId`, `linkedInvoiceNumber`, `financialYear`, `pdfPath`, `snapshot`, `issuedAt` | Unique: `number`; Index: `orderId`, `financialYear + type` |
| `counters` | Atomic sequence generator | `_id` (e.g. `invoice_2026_27`, `order_seq`, `complaint_seq`), `seq` | `_id` (built-in) |
| `emailLogs` | DPDP ≥ 1y email metadata log | `messageId`, `emailType`, `recipientHash`/masked, `orderId`, `status` (`queued`/`sent`/`delivered`/`bounced`/`failed`/`deferred`), `provider`, `attemptCount`, `errorCode`, `createdAt`, `updatedAt` | Unique: `messageId` (sparse); Index: `createdAt`, `status + emailType` |
| `auditLogs` | Privileged action trail | `actorUserId`, `actorRole`, `action`, `entityType`, `entityId`, `requestId`, `summary`, `beforeRedacted`, `afterRedacted`, `createdAt` | Index: `createdAt DESC`, `entityType + entityId`, `actorUserId` |
| `complaints` | Grievance submissions | `referenceNumber`, `userId` (optional), `name`, `email`, `phone`, `orderNumber` (optional), `category`, `message`, `status` (`open`/`acknowledged`/`resolved`), `acknowledgedAt`, `resolvedAt`, `createdAt` | Unique: `referenceNumber`; Index: `status + createdAt` |
| `consents` | DPDP notice & analytics consent | `userId` / `anonId`, `type` (`privacy_notice`/`analytics`/`age_18_plus`), `granted`, `policyVersion`, `createdAt`, `withdrawnAt` | Index: `userId + type + createdAt DESC` |

---

## 3. Data Integrity & Concurrency Patterns

- **30-Day Lowest Price Query:** Compute `min(effectivePricePaise)` from `priceHistory` for `variantId` where `changedAt >= now - 30d` (plus the active price immediately preceding the window start).
- **Atomic Stock Reservation:** Inside a MongoDB Replica Set transaction, execute conditional `updateOne` matching `stockQty - reservedQty >= requestedQty` and incrementing `reservedQty`.
- **Atomic Order Conversion:** Verify reservation `status === 'active'`, decrement `stockQty` and `reservedQty` together, mark reservation `converted`, and persist immutable `orders` snapshot in one transaction.
- **NoSQL Injection Defense:** `mongoose.set('sanitizeFilter', true)` enabled globally; never pass raw client objects into query filters or update operators.
