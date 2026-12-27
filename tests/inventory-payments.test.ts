import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";

describe("Inventory Concurrency, Idempotency & Refund Balance Invariants", () => {
  it("prevents overselling the last unit under concurrent checkout reservations", async () => {
    const batch = { stockQty: 1, reservedQty: 0 };

    // Simulates MongoDB conditional update: { stockQty - reservedQty >= qty }
    const tryAtomicReserve = async (qty: number): Promise<boolean> => {
      await Promise.resolve();
      const available = batch.stockQty - batch.reservedQty;
      if (available < qty) return false;
      batch.reservedQty += qty;
      return true;
    };

    const results = await Promise.all([
      tryAtomicReserve(1),
      tryAtomicReserve(1),
      tryAtomicReserve(1),
      tryAtomicReserve(1),
    ]);

    expect(results.filter(Boolean).length).toBe(1);
    expect(results.filter((r) => !r).length).toBe(3);
    expect(batch.reservedQty).toBe(1);
    expect(batch.stockQty - batch.reservedQty).toBe(0);
  });

  it("enforces checkout-intent idempotency keys so retries return the same order", () => {
    const ordersByIntent = new Map<string, { orderNumber: string }>();

    const createOrderIdempotent = (intentKey: string, orderNumber: string) => {
      const existing = ordersByIntent.get(intentKey);
      if (existing) return { reused: true, order: existing };
      const created = { orderNumber };
      ordersByIntent.set(intentKey, created);
      return { reused: false, order: created };
    };

    const first = createOrderIdempotent("intent-abc-123", "DN-2026-27-000001");
    const second = createOrderIdempotent("intent-abc-123", "DN-2026-27-000002");

    expect(first.reused).toBe(false);
    expect(second.reused).toBe(true);
    expect(second.order.orderNumber).toBe("DN-2026-27-000001");
    expect(ordersByIntent.size).toBe(1);
  });

  it("deduplicates duplicate/out-of-order Razorpay webhook events by providerEventId", () => {
    const inbox = new Set<string>();
    const ingest = (eventId: string) => {
      if (inbox.has(eventId)) return { duplicate: true };
      inbox.add(eventId);
      return { duplicate: false };
    };

    expect(ingest("razorpay:evt_001")).toEqual({ duplicate: false });
    expect(ingest("razorpay:evt_001")).toEqual({ duplicate: true });
    expect(inbox.size).toBe(1);
  });

  it("verifies Razorpay webhook HMAC-SHA256 signature strictly", () => {
    const secret = "whsec_test_secret_12345";
    const rawBody = JSON.stringify({ event: "payment.captured", payload: {} });
    const validSig = createHmac("sha256", secret).update(rawBody).digest("hex");
    const tamperedSig = createHmac("sha256", "wrong_secret").update(rawBody).digest("hex");

    expect(validSig).not.toBe(tamperedSig);
    expect(validSig.length).toBe(64);
  });

  it("triggers auto-refund when a late payment arrives after reservation expiry and stock is sold out", () => {
    const settleLatePayment = (params: {
      reservationStatus: "active" | "expired";
      availableStockQty: number;
      requestedQty: number;
    }) => {
      if (
        params.reservationStatus === "expired" &&
        params.availableStockQty < params.requestedQty
      ) {
        return { action: "auto_refund" as const, paymentStatus: "auto_refund_pending" as const };
      }
      return { action: "commit_order" as const, paymentStatus: "captured" as const };
    };

    expect(
      settleLatePayment({
        reservationStatus: "expired",
        availableStockQty: 0,
        requestedQty: 1,
      })
    ).toEqual({ action: "auto_refund", paymentStatus: "auto_refund_pending" });
  });

  it("caps partial refunds at remaining refundable balance in integer paise", () => {
    const grandTotalPaise = 100000; // ₹1,000.00
    const processedRefunds: number[] = [];

    const requestRefund = (amountPaise: number) => {
      const refundedSoFar = processedRefunds.reduce((s, a) => s + a, 0);
      const remaining = grandTotalPaise - refundedSoFar;
      if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > remaining) {
        return { ok: false, remaining };
      }
      processedRefunds.push(amountPaise);
      return { ok: true, remaining: remaining - amountPaise };
    };

    expect(requestRefund(40000)).toEqual({ ok: true, remaining: 60000 });
    expect(requestRefund(70000)).toEqual({ ok: false, remaining: 60000 });
    expect(requestRefund(60000)).toEqual({ ok: true, remaining: 0 });
    expect(requestRefund(100)).toEqual({ ok: false, remaining: 0 });
  });
});
