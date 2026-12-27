"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { OrderStatusBadge } from "@/components/storefront/OrderStatusBadge";
import type { DisplayOrderStatus } from "@/lib/orders";
import { formatPaiseToInr } from "@/lib/pricing";

interface AdminOrderDetailResponse {
  role: string;
  maskedForSupport: boolean;
  order: {
    id: string;
    orderNumber: string;
    displayStatus: DisplayOrderStatus;
    orderStatus: string;
    paymentStatus: string;
    fulfilmentStatus: string;
    customerEmail: string;
    invoiceNumber: string | null;
    razorpayOrderId: string | null;
    razorpayPaymentId: string | null;
    subtotalPaise: number;
    discountPaise: number;
    couponCode: string | null;
    deliveryFeePaise: number;
    taxableTotalPaise: number;
    totalTaxPaise: number;
    grandTotalPaise: number;
    cancelReason: string | null;
    returnRequestedAt: string | null;
    returnReason: string | null;
    createdAt: string;
    paidAt: string | null;
    shippingAddressSnapshot: {
      recipient: string;
      phone: string;
      addressLine1: string;
      addressLine2: string;
      landmark: string;
      city: string;
      state: string;
      pincode: string;
      country: string;
    };
    items: Array<{
      sku: string;
      title: string;
      variantLabel: string;
      hsnCode: string;
      gstPercent: number;
      batchNumbers: string[];
      qty: number;
      taxablePaise: number;
      totalTaxPaise: number;
      lineTotalPaise: number;
    }>;
  };
  shipment: {
    id: string;
    provider: string;
    shiprocketOrderId: string | null;
    shipmentId: string | null;
    awbCode: string | null;
    courierName: string | null;
    trackingUrl: string | null;
    status: string;
    rawCourierStatus: string | null;
    events: Array<{
      status: string;
      rawStatus: string;
      activity: string;
      location: string;
      timestamp: string;
    }>;
  } | null;
  auditLogs: Array<{
    action: string;
    actorRole: string;
    summary: string;
    createdAt: string;
  }>;
}

const OPS_ROLES = new Set([
  "super_admin",
  "store_admin",
  "order_shipping_staff",
]);

export function AdminOrderDetailClient({
  orderNumber,
}: {
  orderNumber: string;
}) {
  const [data, setData] = useState<AdminOrderDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [emailType, setEmailType] = useState<
    "order_confirmation" | "order_shipped" | "order_delivered"
  >("order_confirmation");

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderNumber)}`,
        { cache: "no-store" }
      );
      const json = (await res.json().catch(() => null)) as
        | AdminOrderDetailResponse
        | { error?: { message?: string } }
        | null;
      if (!res.ok || !json || !("order" in json)) {
        setError(
          (json && "error" in json ? json.error?.message : null) ??
            "Could not load order details."
        );
        return;
      }
      setData(json);
    } catch {
      setError("Network error while loading order.");
    } finally {
      setLoading(false);
    }
  }, [orderNumber]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function runAction(
    key: string,
    url: string,
    body?: Record<string, unknown>,
    successMsg?: string
  ) {
    setActionBusy(key);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : JSON.stringify({}),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        setError(json?.error?.message ?? "Action failed.");
        return;
      }
      setNotice(successMsg ?? "Action completed.");
      await loadDetail();
    } catch {
      setError("Network error while performing action.");
    } finally {
      setActionBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-8 text-sm text-stone-600">
        Loading order {orderNumber}...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        <p>{error ?? "Order not found."}</p>
        <Link href="/admin/orders" className="font-medium underline">
          ← Back to Orders
        </Link>
      </div>
    );
  }

  const { order, shipment, auditLogs, role, maskedForSupport } = data;
  const canOperate = OPS_ROLES.has(role);
  const canPack =
    canOperate &&
    order.orderStatus === "paid" &&
    order.fulfilmentStatus === "unfulfilled";
  const canShip =
    canOperate &&
    order.orderStatus === "paid" &&
    (order.fulfilmentStatus === "unfulfilled" ||
      order.fulfilmentStatus === "packed") &&
    !shipment?.shipmentId;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin/orders"
            className="text-xs font-medium text-emerald-800 hover:underline"
          >
            ← Back to Orders
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-stone-950">
              {order.orderNumber}
            </h1>
            <OrderStatusBadge status={order.displayStatus} />
            {maskedForSupport && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                Read-only (Masked)
              </span>
            )}
          </div>
          <p className="text-xs text-stone-600">
            Created {new Date(order.createdAt).toLocaleString("en-IN")} ·
            Invoice: {order.invoiceNumber ?? "—"}
          </p>
        </div>

        {order.paidAt && !maskedForSupport && (
          <a
            href={`/api/orders/${encodeURIComponent(order.orderNumber)}/invoice`}
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-900 hover:bg-stone-50"
          >
            Download Invoice PDF
          </a>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {/* Operations Panel (hidden for support_staff read-only) */}
      {canOperate && (
        <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-stone-950">
            Order Operations
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!canPack || actionBusy !== null}
              onClick={() =>
                void runAction(
                  "pack",
                  `/api/admin/orders/${encodeURIComponent(order.id)}/pack`,
                  undefined,
                  `Order ${order.orderNumber} marked as Packed.`
                )
              }
              className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              {actionBusy === "pack" ? "Updating..." : "Mark as Packed"}
            </button>

            <button
              type="button"
              disabled={!canShip || actionBusy !== null}
              onClick={() =>
                void runAction(
                  "ship",
                  `/api/admin/orders/${encodeURIComponent(order.id)}/ship`,
                  undefined,
                  `Shipment created for ${order.orderNumber}.`
                )
              }
              className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              {actionBusy === "ship"
                ? "Creating Shipment..."
                : shipment?.shipmentId
                  ? "Shipment Created"
                  : "Ship / Generate AWB"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-stone-100 pt-4">
            <label htmlFor="resend-email-type" className="text-xs font-medium text-stone-700">
              Resend Email:
            </label>
            <select
              id="resend-email-type"
              value={emailType}
              onChange={(e) =>
                setEmailType(
                  e.target.value as
                    | "order_confirmation"
                    | "order_shipped"
                    | "order_delivered"
                )
              }
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
            >
              <option value="order_confirmation">Order Confirmation</option>
              <option value="order_shipped">Order Shipped</option>
              <option value="order_delivered">Order Delivered</option>
            </select>
            <button
              type="button"
              disabled={actionBusy !== null}
              onClick={() =>
                void runAction(
                  "email",
                  `/api/admin/orders/${encodeURIComponent(order.id)}/resend-email`,
                  { emailType },
                  `Email (${emailType}) queued for resend.`
                )
              }
              className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
            >
              {actionBusy === "email" ? "Queueing..." : "Resend Email"}
            </button>
          </div>
        </section>
      )}

      {(order.cancelReason || order.returnRequestedAt) && (
        <section className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          {order.cancelReason && (
            <p>
              <strong>Cancellation Reason:</strong> {order.cancelReason}
            </p>
          )}
          {order.returnRequestedAt && (
            <p>
              <strong>Return Requested:</strong>{" "}
              {new Date(order.returnRequestedAt).toLocaleString("en-IN")} —{" "}
              {order.returnReason}
            </p>
          )}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Customer & Shipping */}
        <section className="space-y-2 rounded-2xl border border-stone-200 bg-white p-5 text-xs text-stone-700 shadow-xs">
          <h2 className="text-sm font-semibold text-stone-950">
            Customer &amp; Delivery Address
          </h2>
          <p>
            <strong>Recipient:</strong> {order.shippingAddressSnapshot.recipient}
          </p>
          <p>
            <strong>Email:</strong> {order.customerEmail}
          </p>
          <p>
            <strong>Phone:</strong> {order.shippingAddressSnapshot.phone}
          </p>
          <p>
            <strong>Address:</strong> {order.shippingAddressSnapshot.addressLine1}
            {order.shippingAddressSnapshot.addressLine2
              ? `, ${order.shippingAddressSnapshot.addressLine2}`
              : ""}
          </p>
          <p>
            {order.shippingAddressSnapshot.city},{" "}
            {order.shippingAddressSnapshot.state} —{" "}
            {order.shippingAddressSnapshot.pincode}
          </p>
          <div className="border-t border-stone-100 pt-2 text-[11px] text-stone-500">
            <p>Razorpay Order: {order.razorpayOrderId ?? "—"}</p>
            <p>Razorpay Payment: {order.razorpayPaymentId ?? "—"}</p>
          </div>
        </section>

        {/* Shipment Identifiers */}
        <section className="space-y-2 rounded-2xl border border-stone-200 bg-white p-5 text-xs text-stone-700 shadow-xs">
          <h2 className="text-sm font-semibold text-stone-950">
            Shipment &amp; Tracking
          </h2>
          {shipment ? (
            <div className="space-y-1">
              <p>
                <strong>Provider:</strong> {shipment.provider}
              </p>
              <p>
                <strong>Status:</strong> {shipment.status}
                {shipment.rawCourierStatus
                  ? ` (${shipment.rawCourierStatus})`
                  : ""}
              </p>
              <p>
                <strong>Shiprocket Order ID:</strong>{" "}
                <span className="font-mono">
                  {shipment.shiprocketOrderId ?? "—"}
                </span>
              </p>
              <p>
                <strong>Shipment ID:</strong>{" "}
                <span className="font-mono">{shipment.shipmentId ?? "—"}</span>
              </p>
              <p>
                <strong>AWB:</strong>{" "}
                <span className="font-mono">{shipment.awbCode ?? "—"}</span>
              </p>
              <p>
                <strong>Courier:</strong> {shipment.courierName ?? "—"}
              </p>
              {shipment.trackingUrl && (
                <a
                  href={shipment.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block pt-1 font-semibold text-emerald-800 underline"
                >
                  Open Courier Tracking ↗
                </a>
              )}
            </div>
          ) : (
            <p className="text-stone-500">
              No shipment has been created for this order yet.
            </p>
          )}
        </section>
      </div>

      {/* Items */}
      <section className="overflow-x-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <h2 className="mb-3 text-sm font-semibold text-stone-950">
          Order Line Items
        </h2>
        <table className="w-full text-left text-xs text-stone-700">
          <thead className="border-b border-stone-200 text-stone-500">
            <tr>
              <th className="py-2 pr-3 font-medium">SKU / Item</th>
              <th className="px-2 py-2 font-medium">Batches</th>
              <th className="px-2 py-2 text-right font-medium">Qty</th>
              <th className="px-2 py-2 text-right font-medium">Taxable</th>
              <th className="px-2 py-2 text-right font-medium">GST</th>
              <th className="py-2 pl-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {order.items.map((item) => (
              <tr key={item.sku}>
                <td className="py-2.5 pr-3">
                  <div className="font-medium text-stone-900">{item.title}</div>
                  <div className="text-[11px] text-stone-500">
                    {item.variantLabel} · {item.sku} · HSN {item.hsnCode || "—"}
                  </div>
                </td>
                <td className="px-2 py-2.5 font-mono text-[11px]">
                  {item.batchNumbers.join(", ") || "—"}
                </td>
                <td className="px-2 py-2.5 text-right">{item.qty}</td>
                <td className="px-2 py-2.5 text-right">
                  {formatPaiseToInr(item.taxablePaise)}
                </td>
                <td className="px-2 py-2.5 text-right">
                  {formatPaiseToInr(item.totalTaxPaise)} ({item.gstPercent}%)
                </td>
                <td className="py-2.5 pl-2 text-right font-semibold text-stone-900">
                  {formatPaiseToInr(item.lineTotalPaise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 flex justify-end border-t border-stone-200 pt-3 text-sm font-semibold text-stone-950">
          Grand Total: {formatPaiseToInr(order.grandTotalPaise)}
        </div>
      </section>

      {/* Audit Trail */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <h2 className="mb-3 text-sm font-semibold text-stone-950">
          Audit Trail
        </h2>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-stone-500">No audit entries recorded yet.</p>
        ) : (
          <ul className="space-y-2 text-xs text-stone-700">
            {auditLogs.map((log, idx) => (
              <li
                key={idx}
                className="flex flex-wrap justify-between gap-2 border-b border-stone-100 pb-2 last:border-b-0 last:pb-0"
              >
                <span>
                  <span className="font-mono font-semibold text-stone-900">
                    {log.action}
                  </span>{" "}
                  ({log.actorRole}) — {log.summary}
                </span>
                <span className="text-stone-500">
                  {new Date(log.createdAt).toLocaleString("en-IN")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
