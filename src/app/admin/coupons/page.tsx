"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatPaiseToInr } from "@/lib/pricing";
import { parseInrToPaise } from "@/lib/form-helpers";

interface CouponRow {
  _id: string;
  code: string;
  type: "flat_paise" | "percent";
  value: number;
  minOrderPaise: number;
  startsAt: string;
  endsAt: string;
  usedCount: number;
  usageLimit: number | null;
  isActive: boolean;
}

export default function AdminCouponsPage() {
  const [rows, setRows] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [type, setType] = useState<"flat_paise" | "percent">("percent");
  const [value, setValue] = useState("10");
  const [minOrderInr, setMinOrderInr] = useState("500");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/coupons");
      const json = (await res.json()) as { data?: CouponRow[]; error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load coupons");
      setRows(json.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load coupons");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/coupons")
      .then(async (res) => {
        const json = (await res.json()) as { data?: CouponRow[]; error?: { message: string } };
        if (!res.ok) throw new Error(json.error?.message ?? "Failed to load coupons");
        if (active) setRows(json.data ?? []);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load coupons");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);

    let parsedValue: number | null = null;
    if (type === "percent") {
      const pct = Number.parseInt(value, 10);
      if (!Number.isInteger(pct) || pct < 1 || pct > 100) {
        setError("Enter a whole percentage between 1 and 100.");
        return;
      }
      parsedValue = pct;
    } else {
      parsedValue = parseInrToPaise(value);
      if (parsedValue === null || parsedValue < 1) {
        setError("Enter a valid discount amount in ₹ (up to 2 decimal places).");
        return;
      }
    }

    const parsedMinOrderPaise = minOrderInr.trim() ? parseInrToPaise(minOrderInr) : 0;
    if (parsedMinOrderPaise === null) {
      setError("Enter a valid minimum order amount in ₹ (up to 2 decimal places).");
      return;
    }

    const now = new Date();
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const res = await fetch("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        type,
        value: parsedValue,
        minOrderPaise: parsedMinOrderPaise,
        startsAt: now.toISOString(),
        endsAt: nextMonth.toISOString(),
        perUserLimit: 1,
      }),
    });
    if (!res.ok) {
      const json = (await res.json()) as { error?: { message: string } };
      setError(json.error?.message ?? "Failed to create coupon");
      return;
    }
    setCode("");
    await load();
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Coupons</h1>
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <form onSubmit={handleCreate} className="grid gap-4 rounded-xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex flex-col gap-1">
          <label htmlFor="coupon-code" className="text-xs font-medium text-stone-700">
            Coupon Code <span className="text-red-600">*</span>
          </label>
          <input
            id="coupon-code"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm uppercase"
            placeholder="e.g. WELCOME10"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="coupon-type" className="text-xs font-medium text-stone-700">
            Discount Type <span className="text-red-600">*</span>
          </label>
          <select
            id="coupon-type"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            value={type}
            onChange={(e) => {
              const nextType = e.target.value as "flat_paise" | "percent";
              setType(nextType);
              setValue(nextType === "percent" ? "10" : "100");
            }}
          >
            <option value="percent">Percentage (%)</option>
            <option value="flat_paise">Flat Amount (₹)</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="coupon-value" className="text-xs font-medium text-stone-700">
            {type === "percent" ? "Discount (%)" : "Discount Amount (₹)"} <span className="text-red-600">*</span>
          </label>
          <input
            id="coupon-value"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            type="number"
            min={type === "percent" ? 1 : 0.01}
            max={type === "percent" ? 100 : undefined}
            step={type === "percent" ? "1" : "0.01"}
            placeholder={type === "percent" ? "e.g. 10" : "e.g. 100"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="coupon-min-order" className="text-xs font-medium text-stone-700">
            Minimum Order (₹) <span className="text-red-600">*</span>
          </label>
          <input
            id="coupon-min-order"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            type="number"
            min={0}
            step="0.01"
            placeholder="e.g. 500"
            value={minOrderInr}
            onChange={(e) => setMinOrderInr(e.target.value)}
            required
          />
        </div>

        <div className="flex items-end">
          <button type="submit" className="w-full rounded-md bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900">
            Add Coupon
          </button>
        </div>
      </form>
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          <thead className="bg-stone-50 text-left font-medium text-stone-600">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Discount</th>
              <th className="px-4 py-3">Min Order</th>
              <th className="px-4 py-3">Valid Until</th>
              <th className="px-4 py-3">Active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-stone-500">Loading...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-stone-500">No coupons yet.</td></tr>
            ) : (
              rows.map((c) => (
                <tr key={c._id}>
                  <td className="px-4 py-3 font-medium">{c.code}</td>
                  <td className="px-4 py-3">{c.type === "percent" ? `${c.value}%` : formatPaiseToInr(c.value)}</td>
                  <td className="px-4 py-3">{formatPaiseToInr(c.minOrderPaise)}</td>
                  <td className="px-4 py-3">{new Date(c.endsAt).toLocaleDateString("en-IN")}</td>
                  <td className="px-4 py-3">{c.isActive ? "Yes" : "No"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
