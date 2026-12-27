"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { OrderStatusBadge } from "@/components/storefront/OrderStatusBadge";
import type { DisplayOrderStatus } from "@/lib/orders";
import { formatPaiseToInr } from "@/lib/pricing";

interface AdminOrderRow {
  id: string;
  orderNumber: string;
  displayStatus: DisplayOrderStatus;
  grandTotalPaise: number;
  itemCount: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  city: string;
  state: string;
  pincode: string;
  awb: string | null;
  invoiceNumber: string | null;
  hasReturnRequest: boolean;
  createdAt: string;
}

const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "paid", label: "Paid (Unfulfilled)" },
  { value: "packed", label: "Packed" },
  { value: "shipped", label: "Shipped" },
  { value: "out_for_delivery", label: "Out for Delivery" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "returned", label: "Returned" },
  { value: "refunded", label: "Refunded" },
  { value: "awaiting_payment", label: "Awaiting Payment" },
];

export function AdminOrdersClient() {
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [role, setRole] = useState<string>("");
  const [maskedForSupport, setMaskedForSupport] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        status: statusFilter,
      });
      if (searchQuery.trim()) {
        params.set("q", searchQuery.trim());
      }
      const res = await fetch(`/api/admin/orders?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as {
        orders?: AdminOrderRow[];
        role?: string;
        maskedForSupport?: boolean;
        pagination?: { total: number; totalPages: number };
        error?: { message?: string };
      } | null;

      if (!res.ok) {
        setError(
          json?.error?.message ?? "Unable to load orders (check role permissions)."
        );
        setOrders([]);
        return;
      }

      setOrders(json?.orders ?? []);
      setRole(json?.role ?? "");
      setMaskedForSupport(Boolean(json?.maskedForSupport));
      setTotal(json?.pagination?.total ?? 0);
      setTotalPages(json?.pagination?.totalPages ?? 1);
    } catch {
      setError("Network error while loading orders.");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, searchQuery]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-950">
            Orders
          </h1>
          <p className="text-sm text-stone-600">
            Manage packing, shipment/AWB generation, and transactional emails.
          </p>
        </div>
        {role && (
          <span className="rounded-full bg-stone-200 px-3 py-1 text-xs font-medium text-stone-800">
            Role: {role}
          </span>
        )}
      </div>

      {maskedForSupport && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <strong>Read-only Support View:</strong> Sensitive customer fields
          (email, phone, street address, payment IDs) are masked. Status changes
          and email resends are restricted to Order/Shipping Staff and Admins.
        </div>
      )}

      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white p-4"
      >
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search order #, invoice #, AWB, city, or pincode..."
          className="min-w-[240px] flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900"
        >
          Filter
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-xs">
        <table className="w-full text-left text-xs text-stone-700">
          <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
            <tr>
              <th className="px-4 py-3 font-medium">Order</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">Destination</th>
              <th className="px-4 py-3 font-medium">AWB</th>
              <th className="px-4 py-3 text-right font-medium">Total</th>
              <th className="px-4 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
                  Loading orders...
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
                  No orders matched your current filters.
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr key={order.id} className="hover:bg-stone-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-stone-900">
                      {order.orderNumber}
                    </div>
                    <div className="text-[11px] text-stone-500">
                      {new Date(order.createdAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      · {order.itemCount} item{order.itemCount === 1 ? "" : "s"}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <OrderStatusBadge status={order.displayStatus} />
                      {order.hasReturnRequest && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                          Return Requested
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-stone-900">
                      {order.customerName}
                    </div>
                    <div className="text-[11px] text-stone-500">
                      {order.customerEmail}
                    </div>
                    <div className="text-[11px] text-stone-500">
                      {order.customerPhone}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {order.city}, {order.state} ({order.pincode})
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    {order.awb || "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-stone-900">
                    {formatPaiseToInr(order.grandTotalPaise)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/admin/orders/${encodeURIComponent(order.orderNumber)}`}
                      className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100"
                    >
                      {maskedForSupport ? "View" : "Manage"}
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-stone-600">
          <span>
            Showing page {page} of {totalPages} ({total} orders)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
