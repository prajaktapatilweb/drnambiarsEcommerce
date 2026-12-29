"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

interface ProductOption {
  _id: string;
  name: string;
  sku: string;
  mrpPaise: number;
  salePricePaise: number | null;
}

interface VariantOption {
  _id: string;
  productId: string;
  sku: string;
  label: string;
  weightGrams: number;
}

interface BatchRow {
  _id: string;
  productId: string;
  variantId: string;
  batchNumber: string;
  mfgDate: string;
  expiryDate: string;
  stockQty: number;
  reservedQty: number;
  lowStockThreshold: number;
  isActive: boolean;
}

const CREATE_NEW_VARIANT = "__new__";

function toDateInputValue(iso: string): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function getDefaultMfgDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getDefaultExpiryDate(): string {
  const nextYear = new Date();
  nextYear.setFullYear(nextYear.getFullYear() + 1);
  return nextYear.toISOString().slice(0, 10);
}

export default function AdminBatchesPage() {
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create form state
  const [productId, setProductId] = useState("");
  const [variantId, setVariantId] = useState(CREATE_NEW_VARIANT);
  const [newVariantLabel, setNewVariantLabel] = useState("Standard");
  const [newVariantWeight, setNewVariantWeight] = useState("100");
  const [batchNumber, setBatchNumber] = useState("");
  const [mfgDate, setMfgDate] = useState(getDefaultMfgDate);
  const [expiryDate, setExpiryDate] = useState(getDefaultExpiryDate);
  const [stockQty, setStockQty] = useState("50");
  const [lowStockThreshold, setLowStockThreshold] = useState("10");

  // Edit row state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBatchNumber, setEditBatchNumber] = useState("");
  const [editMfgDate, setEditMfgDate] = useState("");
  const [editExpiryDate, setEditExpiryDate] = useState("");
  const [editStockQty, setEditStockQty] = useState("0");
  const [editLowThreshold, setEditLowThreshold] = useState("10");
  const [editIsActive, setEditIsActive] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bRes, pRes, vRes] = await Promise.all([
        fetch("/api/admin/batches"),
        fetch("/api/admin/products"),
        fetch("/api/admin/variants"),
      ]);
      const bJson = (await bRes.json()) as { data?: BatchRow[]; error?: { message: string } };
      const pJson = (await pRes.json()) as { data?: ProductOption[]; error?: { message: string } };
      const vJson = (await vRes.json()) as { data?: VariantOption[]; error?: { message: string } };
      if (!bRes.ok) throw new Error(bJson.error?.message ?? "Failed to load batches");
      if (!pRes.ok) throw new Error(pJson.error?.message ?? "Failed to load products");
      if (!vRes.ok) throw new Error(vJson.error?.message ?? "Failed to load variants");

      setBatches(bJson.data ?? []);
      const prods = pJson.data ?? [];
      setProducts(prods);
      const vars = vJson.data ?? [];
      setVariants(vars);

      setProductId((prev) => prev || prods[0]?._id || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load inventory data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/batches"),
      fetch("/api/admin/products"),
      fetch("/api/admin/variants"),
    ])
      .then(async ([bRes, pRes, vRes]) => {
        const bJson = (await bRes.json()) as { data?: BatchRow[]; error?: { message: string } };
        const pJson = (await pRes.json()) as { data?: ProductOption[]; error?: { message: string } };
        const vJson = (await vRes.json()) as { data?: VariantOption[]; error?: { message: string } };
        if (!bRes.ok) throw new Error(bJson.error?.message ?? "Failed to load batches");
        if (!pRes.ok) throw new Error(pJson.error?.message ?? "Failed to load products");
        if (!vRes.ok) throw new Error(vJson.error?.message ?? "Failed to load variants");
        if (!active) return;
        setBatches(bJson.data ?? []);
        const prods = pJson.data ?? [];
        setProducts(prods);
        const vars = vJson.data ?? [];
        setVariants(vars);
        const firstProdId = prods[0]?._id ?? "";
        if (firstProdId) {
          setProductId(firstProdId);
          const firstVar = vars.find((v) => v.productId === firstProdId);
          setVariantId(firstVar ? firstVar._id : CREATE_NEW_VARIANT);
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load inventory data");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const productById = new Map(products.map((p) => [p._id, p]));
  const variantById = new Map(variants.map((v) => [v._id, v]));
  const productVariants = variants.filter((v) => v.productId === productId);

  function handleProductChange(nextProductId: string) {
    setProductId(nextProductId);
    const matching = variants.filter((v) => v.productId === nextProductId);
    setVariantId(matching[0]?._id ?? CREATE_NEW_VARIANT);
  }

  async function handleCreateBatch(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const selectedProduct = productById.get(productId);
    if (!selectedProduct) {
      setError("Please select a product.");
      return;
    }

    const parsedStock = Number.parseInt(stockQty, 10);
    const parsedLow = Number.parseInt(lowStockThreshold, 10);
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      setError("Stock quantity must be a whole number (0 or more).");
      return;
    }
    if (!Number.isInteger(parsedLow) || parsedLow < 0) {
      setError("Low stock alert must be a whole number (0 or more).");
      return;
    }
    if (new Date(expiryDate).getTime() <= new Date(mfgDate).getTime()) {
      setError("Expiry date must be after the manufacturing date.");
      return;
    }

    setSaving(true);
    try {
      let resolvedVariantId = variantId;

      if (variantId === CREATE_NEW_VARIANT) {
        const label = newVariantLabel.trim() || "Standard";
        const weight = Number.parseInt(newVariantWeight, 10);
        if (!Number.isInteger(weight) || weight < 0) {
          throw new Error("Weight must be a whole number of grams (0 or more).");
        }
        const suffix = label.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "STD";
        const existingCount = productVariants.length;
        const variantSku =
          existingCount === 0
            ? selectedProduct.sku
            : `${selectedProduct.sku}-${suffix}-${existingCount + 1}`.slice(0, 40);

        const vRes = await fetch("/api/admin/variants", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: selectedProduct._id,
            sku: variantSku,
            label,
            mrpPaise: selectedProduct.mrpPaise,
            salePricePaise: selectedProduct.salePricePaise,
            weightGrams: weight,
          }),
        });
        const vJson = (await vRes.json()) as { data?: VariantOption; error?: { message: string } };
        if (!vRes.ok || !vJson.data?._id) {
          throw new Error(vJson.error?.message ?? "Failed to create pack size variant");
        }
        resolvedVariantId = vJson.data._id;
      }

      const bRes = await fetch("/api/admin/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProduct._id,
          variantId: resolvedVariantId,
          batchNumber: batchNumber.trim().toUpperCase(),
          mfgDate,
          expiryDate,
          stockQty: parsedStock,
          lowStockThreshold: parsedLow,
        }),
      });
      const bJson = (await bRes.json()) as { error?: { message: string } };
      if (!bRes.ok) throw new Error(bJson.error?.message ?? "Failed to create batch");

      setBatchNumber("");
      setVariantId(resolvedVariantId);
      setMessage("Batch created and inventory updated.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create batch");
    } finally {
      setSaving(false);
    }
  }

  function startEdit(batch: BatchRow) {
    setMessage(null);
    setError(null);
    setEditingId(batch._id);
    setEditBatchNumber(batch.batchNumber);
    setEditMfgDate(toDateInputValue(batch.mfgDate));
    setEditExpiryDate(toDateInputValue(batch.expiryDate));
    setEditStockQty(String(batch.stockQty));
    setEditLowThreshold(String(batch.lowStockThreshold));
    setEditIsActive(batch.isActive);
  }

  function cancelEdit() {
    setEditingId(null);
  }

  async function saveEdit(id: string) {
    setMessage(null);
    setError(null);

    const parsedStock = Number.parseInt(editStockQty, 10);
    const parsedLow = Number.parseInt(editLowThreshold, 10);
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      setError("Stock quantity must be a whole number (0 or more).");
      return;
    }
    if (!Number.isInteger(parsedLow) || parsedLow < 0) {
      setError("Low stock alert must be a whole number (0 or more).");
      return;
    }
    if (new Date(editExpiryDate).getTime() <= new Date(editMfgDate).getTime()) {
      setError("Expiry date must be after the manufacturing date.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/admin/batches/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchNumber: editBatchNumber.trim().toUpperCase(),
          mfgDate: editMfgDate,
          expiryDate: editExpiryDate,
          stockQty: parsedStock,
          lowStockThreshold: parsedLow,
          isActive: editIsActive,
        }),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to update batch");
      setEditingId(null);
      setMessage("Batch updated.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update batch");
    } finally {
      setSaving(false);
    }
  }

  async function adjustStock(id: string, nextQty: number) {
    setMessage(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/batches/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stockQty: nextQty }),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to update stock");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update stock");
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Batches &amp; Inventory</h1>

      {message && <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <form
        onSubmit={handleCreateBatch}
        className="grid gap-4 rounded-xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="batch-product" className="text-xs font-medium text-stone-700">
            Product <span className="text-red-600">*</span>
          </label>
          <select
            id="batch-product"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            value={productId}
            onChange={(e) => handleProductChange(e.target.value)}
            required
          >
            <option value="">Select product</option>
            {products.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="batch-variant" className="text-xs font-medium text-stone-700">
            Pack Size / Variant <span className="text-red-600">*</span>
          </label>
          <select
            id="batch-variant"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            value={variantId}
            onChange={(e) => setVariantId(e.target.value)}
            required
          >
            {productVariants.map((v) => (
              <option key={v._id} value={v._id}>
                {v.label} ({v.sku})
              </option>
            ))}
            <option value={CREATE_NEW_VARIANT}>+ Create new pack size</option>
          </select>
        </div>

        {variantId === CREATE_NEW_VARIANT && (
          <>
            <div className="flex flex-col gap-1">
              <label htmlFor="new-variant-label" className="text-xs font-medium text-stone-700">
                Pack Size Label <span className="text-red-600">*</span>
              </label>
              <input
                id="new-variant-label"
                className="rounded-md border border-stone-300 px-3 py-2 text-sm"
                placeholder="e.g. 100 ml"
                value={newVariantLabel}
                onChange={(e) => setNewVariantLabel(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="new-variant-weight" className="text-xs font-medium text-stone-700">
                Weight (grams) <span className="text-red-600">*</span>
              </label>
              <input
                id="new-variant-weight"
                className="rounded-md border border-stone-300 px-3 py-2 text-sm"
                type="number"
                min={0}
                placeholder="e.g. 100"
                value={newVariantWeight}
                onChange={(e) => setNewVariantWeight(e.target.value)}
                required
              />
            </div>
          </>
        )}

        <div className="flex flex-col gap-1">
          <label htmlFor="batch-number" className="text-xs font-medium text-stone-700">
            Batch Number <span className="text-red-600">*</span>
          </label>
          <input
            id="batch-number"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm uppercase"
            placeholder="e.g. BATCH-001"
            value={batchNumber}
            onChange={(e) => setBatchNumber(e.target.value)}
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="batch-mfg-date" className="text-xs font-medium text-stone-700">
            Manufacturing Date <span className="text-red-600">*</span>
          </label>
          <input
            id="batch-mfg-date"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            type="date"
            value={mfgDate}
            onChange={(e) => setMfgDate(e.target.value)}
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="batch-expiry-date" className="text-xs font-medium text-stone-700">
            Expiry / Best Before <span className="text-red-600">*</span>
          </label>
          <input
            id="batch-expiry-date"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="batch-stock-qty" className="text-xs font-medium text-stone-700">
            Stock Quantity <span className="text-red-600">*</span>
          </label>
          <input
            id="batch-stock-qty"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            type="number"
            min={0}
            placeholder="e.g. 50"
            value={stockQty}
            onChange={(e) => setStockQty(e.target.value)}
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="batch-low-threshold" className="text-xs font-medium text-stone-700">
            Low Stock Alert <span className="text-red-600">*</span>
          </label>
          <input
            id="batch-low-threshold"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            type="number"
            min={0}
            placeholder="e.g. 10"
            value={lowStockThreshold}
            onChange={(e) => setLowStockThreshold(e.target.value)}
            required
          />
        </div>

        <div className="flex items-end sm:col-span-2 lg:col-span-1">
          <button
            type="submit"
            disabled={saving || products.length === 0}
            className="w-full rounded-md bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Add Batch"}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          <thead className="bg-stone-50 text-left font-medium text-stone-600">
            <tr>
              <th className="px-4 py-3">Product / Pack</th>
              <th className="px-4 py-3">Batch #</th>
              <th className="px-4 py-3">Mfg Date</th>
              <th className="px-4 py-3">Expiry / Best Before</th>
              <th className="px-4 py-3">Stock</th>
              <th className="px-4 py-3">Reserved</th>
              <th className="px-4 py-3">Low Alert</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-stone-500">
                  Loading...
                </td>
              </tr>
            ) : batches.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-stone-500">
                  No batches yet. Add one above to put a product in stock.
                </td>
              </tr>
            ) : (
              batches.map((b) => {
                const product = productById.get(b.productId);
                const variant = variantById.get(b.variantId);
                const isEditing = editingId === b._id;

                return (
                  <tr key={b._id}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{product?.name ?? "—"}</div>
                      <div className="text-xs text-stone-500">{variant?.label ?? "—"}</div>
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {isEditing ? (
                        <input
                          aria-label="Batch number"
                          className="w-28 rounded border border-stone-300 px-2 py-1 text-xs uppercase"
                          value={editBatchNumber}
                          onChange={(e) => setEditBatchNumber(e.target.value)}
                        />
                      ) : (
                        b.batchNumber
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <input
                          aria-label="Manufacturing date"
                          type="date"
                          className="rounded border border-stone-300 px-2 py-1 text-xs"
                          value={editMfgDate}
                          onChange={(e) => setEditMfgDate(e.target.value)}
                        />
                      ) : (
                        new Date(b.mfgDate).toLocaleDateString("en-IN")
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <input
                          aria-label="Expiry date"
                          type="date"
                          className="rounded border border-stone-300 px-2 py-1 text-xs"
                          value={editExpiryDate}
                          onChange={(e) => setEditExpiryDate(e.target.value)}
                        />
                      ) : (
                        new Date(b.expiryDate).toLocaleDateString("en-IN")
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <input
                          aria-label="Stock quantity"
                          type="number"
                          min={0}
                          className="w-20 rounded border border-stone-300 px-2 py-1 text-xs"
                          value={editStockQty}
                          onChange={(e) => setEditStockQty(e.target.value)}
                        />
                      ) : (
                        b.stockQty
                      )}
                    </td>
                    <td className="px-4 py-3">{b.reservedQty}</td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <input
                          aria-label="Low stock alert"
                          type="number"
                          min={0}
                          className="w-20 rounded border border-stone-300 px-2 py-1 text-xs"
                          value={editLowThreshold}
                          onChange={(e) => setEditLowThreshold(e.target.value)}
                        />
                      ) : (
                        b.lowStockThreshold
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <label className="flex items-center gap-1.5 text-xs">
                          <input
                            type="checkbox"
                            checked={editIsActive}
                            onChange={(e) => setEditIsActive(e.target.checked)}
                          />
                          Active
                        </label>
                      ) : b.isActive ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                          Active
                        </span>
                      ) : (
                        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isEditing ? (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void saveEdit(b._id)}
                            className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="rounded border border-stone-300 px-2.5 py-1 text-xs hover:bg-stone-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(b)}
                            className="rounded border border-stone-300 px-2.5 py-1 text-xs font-medium hover:bg-stone-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void adjustStock(b._id, b.stockQty + 10)}
                            className="rounded border border-stone-300 px-2 py-1 text-xs hover:bg-stone-50"
                          >
                            +10
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
