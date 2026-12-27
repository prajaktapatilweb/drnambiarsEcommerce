import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomerOrderActions } from "@/components/storefront/CustomerOrderActions";
import { OrderStatusBadge } from "@/components/storefront/OrderStatusBadge";
import { connectToDatabase } from "@/lib/db";
import {
  TIMELINE_STEPS,
  deriveDisplayOrderStatus,
  getReturnWindowDays,
  isOrderCancelEligible,
  isOrderReturnEligible,
} from "@/lib/orders";
import { formatPaiseToInr } from "@/lib/pricing";
import { requireOwnership } from "@/lib/rbac";
import { Order, Shipment } from "@/models";

export const metadata: Metadata = {
  title: "Order Details | Dr. Nambiar's",
};

export const dynamic = "force-dynamic";

const STEP_INDEX: Record<string, number> = {
  paid: 0,
  packed: 1,
  shipped: 2,
  out_for_delivery: 3,
  delivered: 4,
};

export default async function CustomerOrderDetailPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  const normalized = orderNumber.trim();
  if (!normalized) notFound();

  await connectToDatabase();
  const order = await Order.findOne({ orderNumber: normalized }).lean();
  if (!order) notFound();

  // Strictly enforce owner check (or explicit staff override) before rendering any order data.
  const ownership = await requireOwnership(
    undefined,
    order.userId.toString(),
    "super_admin",
    "store_admin"
  );

  if (!ownership.ok) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
        <h1 className="text-xl font-semibold text-red-900">Access Denied</h1>
        <p className="text-sm text-red-800">
          You must be signed in as the account owner to view this order.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            href={`/login?next=/account/orders/${encodeURIComponent(normalized)}`}
            className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            Sign in
          </Link>
          <Link
            href="/account/orders"
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
          >
            My Orders
          </Link>
        </div>
      </div>
    );
  }

  const shipment = await Shipment.findOne({ orderId: order._id }).lean();
  const displayStatus = deriveDisplayOrderStatus(order);
  const currentStepIdx = STEP_INDEX[displayStatus] ?? -1;
  const isTerminalAlternate =
    displayStatus === "cancelled" ||
    displayStatus === "returned" ||
    displayStatus === "refunded";

  const returnWindowDays = getReturnWindowDays();
  const returnEligibility = isOrderReturnEligible({
    orderStatus: order.orderStatus,
    fulfilmentStatus: order.fulfilmentStatus,
    deliveredAt: shipment?.deliveredAt ?? null,
    returnWindowDays,
  });

  const trackingUrl = shipment?.trackingUrl ?? order.shipment?.trackingUrl ?? null;
  const awbCode = shipment?.awbCode ?? order.shipment?.awb ?? null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/account/orders"
            className="text-xs font-medium text-emerald-800 hover:underline"
          >
            ← Back to My Orders
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">
              Order {order.orderNumber}
            </h1>
            <OrderStatusBadge status={displayStatus} />
          </div>
          <p className="text-xs text-stone-600">
            Placed on{" "}
            {order.createdAt.toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
            {order.invoiceNumber ? ` · Invoice: ${order.invoiceNumber}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {order.paidAt && (
            <a
              href={`/api/orders/${encodeURIComponent(order.orderNumber)}/invoice`}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-900 shadow-xs transition hover:bg-stone-50"
            >
              Download GST Invoice (PDF)
            </a>
          )}
          {trackingUrl && (
            <a
              href={trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-900"
            >
              Track Shipment ↗
            </a>
          )}
        </div>
      </div>

      {/* Live Status Timeline */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-semibold text-stone-950">
          Order Status Timeline
        </h2>
        {isTerminalAlternate ? (
          <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-800">
            Current state:{" "}
            <strong className="uppercase">{displayStatus}</strong>
            {order.cancelledAt && (
              <span className="ml-2 text-xs text-stone-600">
                (on{" "}
                {order.cancelledAt.toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
                )
              </span>
            )}
            {order.refundedAt && (
              <span className="ml-2 text-xs text-stone-600">
                (refunded on{" "}
                {order.refundedAt.toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
                )
              </span>
            )}
            {order.cancelReason && (
              <p className="mt-1 text-xs text-stone-600">
                Reason: {order.cancelReason}
              </p>
            )}
          </div>
        ) : (
          <ol className="mt-4 grid gap-3 sm:grid-cols-5">
            {TIMELINE_STEPS.map((step, idx) => {
              const reached = currentStepIdx >= idx;
              return (
                <li
                  key={step.key}
                  className={`rounded-xl border px-3 py-2.5 text-center text-xs font-medium ${
                    reached
                      ? "border-emerald-700 bg-emerald-50 text-emerald-950"
                      : "border-stone-200 bg-stone-50 text-stone-400"
                  }`}
                >
                  <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold">
                    {reached ? "✓" : idx + 1}
                  </div>
                  {step.label}
                </li>
              );
            })}
          </ol>
        )}

        {(awbCode || shipment?.courierName) && (
          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-stone-100 pt-4 text-xs text-stone-700">
            {shipment?.courierName && (
              <span>
                <strong>Courier:</strong> {shipment.courierName}
              </span>
            )}
            {awbCode && (
              <span>
                <strong>AWB:</strong> <span className="font-mono">{awbCode}</span>
              </span>
            )}
          </div>
        )}

        {shipment && shipment.events.length > 0 && (
          <div className="mt-4 border-t border-stone-100 pt-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">
              Tracking History
            </h3>
            <ul className="space-y-2 text-xs text-stone-700">
              {[...shipment.events].reverse().map((ev, idx) => (
                <li key={idx} className="flex flex-wrap justify-between gap-2">
                  <span>
                    <strong className="text-stone-900">{ev.rawStatus}</strong>
                    {ev.activity && ev.activity !== ev.rawStatus
                      ? ` — ${ev.activity}`
                      : ""}
                    {ev.location ? ` (${ev.location})` : ""}
                  </span>
                  <span className="text-stone-500">
                    {ev.timestamp.toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Eligible Customer Actions */}
      <CustomerOrderActions
        orderNumber={order.orderNumber}
        canCancel={isOrderCancelEligible(order)}
        canRequestReturn={returnEligibility.eligible && !order.returnRequestedAt}
        returnWindowDays={returnWindowDays}
        returnDeadlineIso={returnEligibility.deadlineIso}
        hasReturnRequest={Boolean(order.returnRequestedAt)}
      />

      {/* Itemized Order Snapshot */}
      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-semibold text-stone-950">
          Itemized Order Snapshot
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-stone-700">
            <thead className="border-b border-stone-200 text-stone-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Item</th>
                <th className="px-2 py-2 font-medium">HSN / GST</th>
                <th className="px-2 py-2 text-right font-medium">Qty</th>
                <th className="px-2 py-2 text-right font-medium">Taxable</th>
                <th className="px-2 py-2 text-right font-medium">Tax</th>
                <th className="py-2 pl-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {order.items.map((item) => (
                <tr key={`${item.sku}`}>
                  <td className="py-3 pr-3">
                    <div className="font-medium text-stone-900">{item.title}</div>
                    <div className="text-[11px] text-stone-500">
                      {item.variantLabel} · SKU: {item.sku}
                    </div>
                  </td>
                  <td className="px-2 py-3 whitespace-nowrap">
                    {item.hsnCode || "—"} · {item.gstPercent}%
                  </td>
                  <td className="px-2 py-3 text-right">{item.qty}</td>
                  <td className="px-2 py-3 text-right">
                    {formatPaiseToInr(item.taxablePaise)}
                  </td>
                  <td className="px-2 py-3 text-right whitespace-nowrap">
                    {order.igstTotalPaise > 0
                      ? `IGST ${formatPaiseToInr(item.igstPaise)}`
                      : `CGST ${formatPaiseToInr(item.cgstPaise)} + SGST ${formatPaiseToInr(item.sgstPaise)}`}
                  </td>
                  <td className="py-3 pl-2 text-right font-semibold text-stone-900">
                    {formatPaiseToInr(item.lineTotalPaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid gap-6 border-t border-stone-200 pt-4 sm:grid-cols-2">
          <div className="space-y-1 text-xs text-stone-700">
            <h3 className="font-semibold text-stone-900">Delivery Address</h3>
            <p>{order.shippingAddressSnapshot.recipient}</p>
            <p>
              {order.shippingAddressSnapshot.addressLine1}
              {order.shippingAddressSnapshot.addressLine2
                ? `, ${order.shippingAddressSnapshot.addressLine2}`
                : ""}
            </p>
            <p>
              {order.shippingAddressSnapshot.city},{" "}
              {order.shippingAddressSnapshot.state} —{" "}
              {order.shippingAddressSnapshot.pincode}
            </p>
            <p>{order.shippingAddressSnapshot.phone}</p>
          </div>

          <dl className="space-y-1.5 text-xs text-stone-700">
            <div className="flex justify-between">
              <dt>Subtotal (GST incl.)</dt>
              <dd>{formatPaiseToInr(order.subtotalPaise)}</dd>
            </div>
            {order.discountPaise > 0 && (
              <div className="flex justify-between text-emerald-800">
                <dt>
                  Coupon{order.couponCode ? ` (${order.couponCode})` : ""}
                </dt>
                <dd>−{formatPaiseToInr(order.discountPaise)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt>Delivery Charge</dt>
              <dd>
                {order.deliveryFeePaise === 0
                  ? "Free"
                  : formatPaiseToInr(order.deliveryFeePaise)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Taxable Value</dt>
              <dd>{formatPaiseToInr(order.taxableTotalPaise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Total GST (incl.)</dt>
              <dd>{formatPaiseToInr(order.totalTaxPaise)}</dd>
            </div>
            <div className="flex justify-between border-t border-stone-200 pt-2 text-sm font-semibold text-stone-950">
              <dt>Grand Total Paid</dt>
              <dd>{formatPaiseToInr(order.grandTotalPaise)}</dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
