import type { Metadata } from "next";
import mongoose from "mongoose";
import Link from "next/link";
import { OrderStatusBadge } from "@/components/storefront/OrderStatusBadge";
import { connectToDatabase } from "@/lib/db";
import { deriveDisplayOrderStatus } from "@/lib/orders";
import { formatPaiseToInr } from "@/lib/pricing";
import { getCurrentSession, type ActiveSession } from "@/lib/session";
import { Order } from "@/models";

export const metadata: Metadata = {
  title: "My Orders | Dr. Nambiar's",
  description: "Track your prepaid orders, download GST invoices, and manage returns.",
};

export const dynamic = "force-dynamic";

export default async function CustomerOrdersPage() {
  let session: ActiveSession | null = null;
  try {
    session = await getCurrentSession();
  } catch {
    session = null;
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-xs">
        <h1 className="text-2xl font-semibold text-stone-950">My Orders</h1>
        <p className="text-sm text-stone-600">
          Please sign in with your verified account to view your orders and
          tracking updates.
        </p>
        <div className="pt-2">
          <Link
            href="/login?next=/account/orders"
            className="inline-flex rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  await connectToDatabase();
  const orders = await Order.find({
    userId: new mongoose.Types.ObjectId(session.userId),
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .select({
      orderNumber: 1,
      orderStatus: 1,
      paymentStatus: 1,
      fulfilmentStatus: 1,
      grandTotalPaise: 1,
      items: 1,
      invoiceNumber: 1,
      shipment: 1,
      createdAt: 1,
    })
    .lean();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-stone-950">
            My Orders
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Track live dispatch status, download GST invoices, and manage
            eligible cancellations or returns.
          </p>
        </div>
        <Link
          href="/account"
          className="text-sm font-medium text-emerald-800 hover:underline"
        >
          ← Back to Account
        </Link>
      </div>

      {orders.length === 0 ? (
        <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-10 text-center shadow-xs">
          <h2 className="text-lg font-semibold text-stone-900">
            No orders yet
          </h2>
          <p className="text-sm text-stone-600">
            Once you place a prepaid order, it will appear here with tracking
            and invoice downloads.
          </p>
          <Link
            href="/catalog"
            className="inline-flex rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            Explore Catalog
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const displayStatus = deriveDisplayOrderStatus(order);
            const itemCount = order.items.reduce((sum, i) => sum + i.qty, 0);
            return (
              <div
                key={order.orderNumber}
                className="flex flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                      className="text-base font-semibold text-emerald-900 hover:underline"
                    >
                      {order.orderNumber}
                    </Link>
                    <OrderStatusBadge status={displayStatus} />
                  </div>
                  <p className="text-xs text-stone-600">
                    Placed on{" "}
                    {order.createdAt.toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}{" "}
                    · {itemCount} {itemCount === 1 ? "item" : "items"} ·{" "}
                    <strong className="text-stone-900">
                      {formatPaiseToInr(order.grandTotalPaise)}
                    </strong>
                  </p>
                  {order.shipment?.awb && (
                    <p className="text-xs text-stone-500">
                      AWB: <span className="font-mono">{order.shipment.awb}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {order.shipment?.trackingUrl && (
                    <a
                      href={order.shipment.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-emerald-700 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                    >
                      Track Shipment
                    </a>
                  )}
                  <Link
                    href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                    className="rounded-lg bg-stone-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-stone-800"
                  >
                    View Details
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
