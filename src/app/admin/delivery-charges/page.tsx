"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatPaiseToInr } from "@/lib/pricing";
import { parseInrToPaise } from "@/lib/form-helpers";

interface DeliveryRuleRow {
  _id: string;
  zone: string;
  state: string | null;
  pincodePrefix: string | null;
  feePaise: number;
  freeAbovePaise: number | null;
  isActive: boolean;
}

export default function AdminDeliveryChargesPage() {
  const [rows, setRows] = useState<DeliveryRuleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [zone, setZone] = useState("");
  const [feeInr, setFeeInr] = useState("70");
  const [freeAboveInr, setFreeAboveInr] = useState("999");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/delivery-charges");
      const json = (await res.json()) as { data?: DeliveryRuleRow[]; error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load rules");
      setRows(json.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load rules");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/delivery-charges")
      .then(async (res) => {
        const json = (await res.json()) as { data?: DeliveryRuleRow[]; error?: { message: string } };
        if (!res.ok) throw new Error(json.error?.message ?? "Failed to load rules");
        if (active) setRows(json.data ?? []);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load rules");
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

    const parsedFeePaise = parseInrToPaise(feeInr);
    if (parsedFeePaise === null) {
      setError("Enter a valid delivery fee in ₹ (up to 2 decimal places).");
      return;
    }

    let parsedFreeAbovePaise: number | null = null;
    if (freeAboveInr.trim()) {
      parsedFreeAbovePaise = parseInrToPaise(freeAboveInr);
      if (parsedFreeAbovePaise === null) {
        setError("Enter a valid free delivery amount in ₹ (up to 2 decimal places).");
        return;
      }
    }

    const res = await fetch("/api/admin/delivery-charges", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        zone,
        feePaise: parsedFeePaise,
        freeAbovePaise: parsedFreeAbovePaise,
      }),
    });
    if (!res.ok) {
      const json = (await res.json()) as { error?: { message: string } };
      setError(json.error?.message ?? "Failed to create rule");
      return;
    }
    setZone("");
    await load();
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Delivery Charges</h1>
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <form onSubmit={handleCreate} className="grid gap-4 rounded-xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="delivery-zone" className="text-xs font-medium text-stone-700">
            Zone Name <span className="text-red-600">*</span>
          </label>
          <input
            id="delivery-zone"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            placeholder="e.g. All India"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="delivery-fee" className="text-xs font-medium text-stone-700">
            Delivery Fee (₹) <span className="text-red-600">*</span>
          </label>
          <input
            id="delivery-fee"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            type="number"
            min={0}
            step="0.01"
            placeholder="e.g. 70"
            value={feeInr}
            onChange={(e) => setFeeInr(e.target.value)}
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="delivery-free-above" className="text-xs font-medium text-stone-700">
            Free Delivery Above (₹) <span className="font-normal text-stone-400">Optional</span>
          </label>
          <input
            id="delivery-free-above"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            type="number"
            min={0}
            step="0.01"
            placeholder="e.g. 999"
            value={freeAboveInr}
            onChange={(e) => setFreeAboveInr(e.target.value)}
          />
        </div>

        <div className="flex items-end">
          <button type="submit" className="w-full rounded-md bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900">
            Add Rule
          </button>
        </div>
      </form>
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          <thead className="bg-stone-50 text-left font-medium text-stone-600">
            <tr>
              <th className="px-4 py-3">Zone</th>
              <th className="px-4 py-3">Fee</th>
              <th className="px-4 py-3">Free Above</th>
              <th className="px-4 py-3">Active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-stone-500">Loading...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-stone-500">No rules yet.</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r._id}>
                  <td className="px-4 py-3 font-medium">{r.zone}</td>
                  <td className="px-4 py-3">{formatPaiseToInr(r.feePaise)}</td>
                  <td className="px-4 py-3">{r.freeAbovePaise !== null ? formatPaiseToInr(r.freeAbovePaise) : "—"}</td>
                  <td className="px-4 py-3">{r.isActive ? "Yes" : "No"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
