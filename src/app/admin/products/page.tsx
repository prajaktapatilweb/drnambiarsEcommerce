"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatPaiseToInr } from "@/lib/pricing";

interface CategoryOption {
  _id: string;
  name: string;
}

interface ProductRow {
  _id: string;
  slug: string;
  sku: string;
  name: string;
  productType: "ayurvedic_medicine" | "food";
  status: "draft" | "approved" | "published";
  approvedBy: string | null;
  mrpPaise: number;
  salePricePaise: number | null;
  allowCouponOnSale: boolean;
  gstPercent: number;
  images: Array<{ path: string; alt: string }>;
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [sku, setSku] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [productType, setProductType] = useState<"ayurvedic_medicine" | "food">("ayurvedic_medicine");
  const [manufacturer, setManufacturer] = useState("Dr. Nambiar (Placeholder)");
  const [mrpPaise, setMrpPaise] = useState("49900");
  const [salePricePaise, setSalePricePaise] = useState("");
  const [gstPercent, setGstPercent] = useState("12");
  const [allowCouponOnSale, setAllowCouponOnSale] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, cRes] = await Promise.all([
        fetch("/api/admin/products"),
        fetch("/api/admin/categories"),
      ]);
      const pJson = (await pRes.json()) as { data?: ProductRow[]; error?: { message: string } };
      const cJson = (await cRes.json()) as { data?: CategoryOption[]; error?: { message: string } };
      if (!pRes.ok) throw new Error(pJson.error?.message ?? "Failed to load products");
      if (!cRes.ok) throw new Error(cJson.error?.message ?? "Failed to load categories");
      setProducts(pJson.data ?? []);
      const cats = cJson.data ?? [];
      setCategories(cats);
      if (!categoryId && cats[0]) {
        setCategoryId(cats[0]._id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [categoryId]);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/admin/products"), fetch("/api/admin/categories")])
      .then(async ([pRes, cRes]) => {
        const pJson = (await pRes.json()) as { data?: ProductRow[]; error?: { message: string } };
        const cJson = (await cRes.json()) as { data?: CategoryOption[]; error?: { message: string } };
        if (!pRes.ok) throw new Error(pJson.error?.message ?? "Failed to load products");
        if (!cRes.ok) throw new Error(cJson.error?.message ?? "Failed to load categories");
        if (!active) return;
        setProducts(pJson.data ?? []);
        const cats = cJson.data ?? [];
        setCategories(cats);
        if (cats[0]) {
          setCategoryId((prev) => prev || cats[0]?._id || "");
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Load failed");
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
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          sku,
          categoryId,
          productType,
          manufacturer,
          countryOfOrigin: "India",
          gstPercent: Number(gstPercent),
          mrpPaise: Number.parseInt(mrpPaise, 10),
          salePricePaise: salePricePaise.trim() ? Number.parseInt(salePricePaise, 10) : null,
          allowCouponOnSale,
        }),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to create product");
      setName("");
      setSlug("");
      setSku("");
      setSalePricePaise("");
      setMessage("Draft product created and initial PriceHistory recorded.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    }
  }

  async function handleApprove(id: string) {
    setMessage(null);
    setError(null);
    const approver = window.prompt("Enter named approver for Drugs & Magic Remedies Act review:");
    if (!approver || !approver.trim()) return;
    try {
      const res = await fetch(`/api/admin/products/${id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvedBy: approver.trim() }),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Approval failed");
      setMessage("Product approved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
    }
  }

  async function handlePublishToggle(id: string, action: "publish" | "unpublish") {
    setMessage(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/products/${id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Action failed");
      setMessage(action === "publish" ? "Product published & cache invalidated." : "Product moved back to draft.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  }

  async function handleImageUpload(id: string, file: File | undefined) {
    if (!file) return;
    setMessage(null);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/admin/products/${id}/images`, {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Image upload failed");
      setMessage("Image validated, re-encoded to WebP, and attached.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image upload failed");
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Products</h1>

      {message && <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <form onSubmit={handleCreate} className="grid gap-3 rounded-xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        <input className="rounded-md border border-stone-300 px-3 py-2 text-sm" placeholder="Product Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input className="rounded-md border border-stone-300 px-3 py-2 text-sm" placeholder="product-slug" value={slug} onChange={(e) => setSlug(e.target.value)} required />
        <input className="rounded-md border border-stone-300 px-3 py-2 text-sm" placeholder="SKU (e.g. ORTHO-OIL-100)" value={sku} onChange={(e) => setSku(e.target.value)} required />
        <select className="rounded-md border border-stone-300 px-3 py-2 text-sm" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
          <option value="">Select category</option>
          {categories.map((c) => (
            <option key={c._id} value={c._id}>{c.name}</option>
          ))}
        </select>
        <select className="rounded-md border border-stone-300 px-3 py-2 text-sm" value={productType} onChange={(e) => setProductType(e.target.value as "ayurvedic_medicine" | "food")}>
          <option value="ayurvedic_medicine">Ayurvedic medicine</option>
          <option value="food">FSSAI food</option>
        </select>
        <input className="rounded-md border border-stone-300 px-3 py-2 text-sm" placeholder="Manufacturer" value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} required />
        <input className="rounded-md border border-stone-300 px-3 py-2 text-sm" type="number" min={0} placeholder="MRP (paise)" value={mrpPaise} onChange={(e) => setMrpPaise(e.target.value)} required />
        <input className="rounded-md border border-stone-300 px-3 py-2 text-sm" type="number" min={0} placeholder="Sale price (paise, optional)" value={salePricePaise} onChange={(e) => setSalePricePaise(e.target.value)} />
        <input className="rounded-md border border-stone-300 px-3 py-2 text-sm" type="number" min={0} max={28} step="0.01" placeholder="GST %" value={gstPercent} onChange={(e) => setGstPercent(e.target.value)} required />
        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input type="checkbox" checked={allowCouponOnSale} onChange={(e) => setAllowCouponOnSale(e.target.checked)} />
          Allow coupon on sale
        </label>
        <button type="submit" className="rounded-md bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 sm:col-span-2 lg:col-span-2">
          Create Draft Product
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          <thead className="bg-stone-50 text-left font-medium text-stone-600">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">MRP / Sale</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Images</th>
              <th className="px-4 py-3 text-right">Workflow</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-stone-500">Loading...</td></tr>
            ) : products.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-stone-500">No products yet.</td></tr>
            ) : (
              products.map((p) => (
                <tr key={p._id}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{p.name}</div>
                    <div className="text-xs text-stone-500">{p.sku} · {p.slug}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">{p.productType}</td>
                  <td className="px-4 py-3">
                    <div>{formatPaiseToInr(p.mrpPaise)}</div>
                    {p.salePricePaise !== null && (
                      <div className="text-xs text-emerald-700">Sale: {formatPaiseToInr(p.salePricePaise)}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium capitalize">
                      {p.status}
                    </span>
                    {p.approvedBy && <div className="mt-1 text-xs text-stone-500">by {p.approvedBy}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-stone-600">{p.images.length} uploaded</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="max-w-44 text-xs"
                        onChange={(e) => void handleImageUpload(p._id, e.target.files?.[0])}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      {p.status === "draft" && (
                        <button type="button" onClick={() => void handleApprove(p._id)} className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700">
                          Approve
                        </button>
                      )}
                      {p.status === "approved" && (
                        <button type="button" onClick={() => void handlePublishToggle(p._id, "publish")} className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800">
                          Publish
                        </button>
                      )}
                      {p.status === "published" && (
                        <button type="button" onClick={() => void handlePublishToggle(p._id, "unpublish")} className="rounded-md bg-stone-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-stone-700">
                          Unpublish
                        </button>
                      )}
                    </div>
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
