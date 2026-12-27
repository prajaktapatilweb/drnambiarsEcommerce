"use client";

import { useCallback, useEffect, useState } from "react";

interface BatchRow {
  _id: string;
  batchNumber: string;
  mfgDate: string;
  expiryDate: string;
  stockQty: number;
  reservedQty: number;
  lowStockThreshold: number;
  isActive: boolean;
}

export default function AdminBatchesPage() {
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/batches");
      const json = (await res.json()) as { data?: BatchRow[]; error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load batches");
      setRows(json.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load batches");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/batches")
      .then(async (res) => {
        const json = (await res.json()) as { data?: BatchRow[]; error?: { message: string } };
        if (!res.ok) throw new Error(json.error?.message ?? "Failed to load batches");
        if (active) setRows(json.data ?? []);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load batches");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function adjustStock(id: string, stockQty: number) {
    const res = await fetch(`/api/admin/batches/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stockQty }),
    });
    if (res.ok) {
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Batches &amp; Inventory</h1>
        <p className="mt-1 text-sm text-stone-600">
          Batch-level manufacturing dates, expiry dates, and stock counts. Use API `POST /api/admin/batches` or seed script to create new batches.
        </p>
      </div>
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          <thead className="bg-stone-50 text-left font-medium text-stone-600">
            <tr>
              <th className="px-4 py-3">Batch #</th>
              <th className="px-4 py-3">Mfg Date</th>
              <th className="px-4 py-3">Expiry / Best Before</th>
              <th className="px-4 py-3">Stock</th>
              <th className="px-4 py-3">Reserved</th>
              <th className="px-4 py-3">Low Threshold</th>
              <th className="px-4 py-3 text-right">Quick Adjust</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-stone-500">Loading...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-stone-500">No batches yet.</td></tr>
            ) : (
              rows.map((b) => (
                <tr key={b._id}>
                  <td className="px-4 py-3 font-medium">{b.batchNumber}</td>
                  <td className="px-4 py-3">{new Date(b.mfgDate).toLocaleDateString("en-IN")}</td>
                  <td className="px-4 py-3">{new Date(b.expiryDate).toLocaleDateString("en-IN")}</td>
                  <td className="px-4 py-3">{b.stockQty}</td>
                  <td className="px-4 py-3">{b.reservedQty}</td>
                  <td className="px-4 py-3">{b.lowStockThreshold}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void adjustStock(b._id, b.stockQty + 10)}
                      className="rounded border border-stone-300 px-2 py-1 text-xs hover:bg-stone-50"
                    >
                      +10
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
