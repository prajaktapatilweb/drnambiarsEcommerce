"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { formatPaiseToInr } from "@/lib/pricing";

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

const PRODUCT_TYPE_LABELS: Record<ProductRow["productType"], string> = {
  ayurvedic_medicine: "Ayurvedic Medicine",
  food: "FSSAI Food",
};

function CreatedProductBanner() {
  const searchParams = useSearchParams();
  const createdSku = searchParams.get("created");
  const [dismissed, setDismissed] = useState(false);

  if (!createdSku || dismissed) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
    >
      <span>
        Draft product <strong>{createdSku}</strong> created and initial PriceHistory recorded.
      </span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="text-xs font-semibold text-emerald-800 hover:underline"
      >
        Dismiss
      </button>
    </div>
  );
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const pRes = await fetch("/api/admin/products");
      const pJson = (await pRes.json()) as {
        data?: ProductRow[];
        error?: { message: string };
      };
      if (!pRes.ok) {
        throw new Error(pJson.error?.message ?? "Failed to load products");
      }
      setProducts(pJson.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/products")
      .then(async (pRes) => {
        const pJson = (await pRes.json()) as {
          data?: ProductRow[];
          error?: { message: string };
        };
        if (!pRes.ok) {
          throw new Error(pJson.error?.message ?? "Failed to load products");
        }
        if (active) setProducts(pJson.data ?? []);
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

  async function handleApprove(id: string) {
    setMessage(null);
    setError(null);
    const approver = window.prompt(
      "Enter named approver for Drugs & Magic Remedies Act review:"
    );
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

  async function handlePublishToggle(
    id: string,
    action: "publish" | "unpublish"
  ) {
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
      setMessage(
        action === "publish"
          ? "Product published & cache invalidated."
          : "Product moved back to draft."
      );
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Products</h1>
          <p className="mt-0.5 text-sm text-stone-500">
            Manage draft approvals, publishing status, and product media.
          </p>
        </div>

        <Link
          href="/admin/products/add"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-900"
        >
          <span aria-hidden="true">+</span> Add Product
        </Link>
      </div>

      <Suspense fallback={null}>
        <CreatedProductBanner />
      </Suspense>

      {message && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-stone-200/80 bg-white shadow-sm">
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
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-stone-500">
                  Loading...
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                  No products yet.{" "}
                  <Link
                    href="/admin/products/add"
                    className="font-medium text-emerald-800 underline"
                  >
                    Create your first product
                  </Link>
                  .
                </td>
              </tr>
            ) : (
              products.map((p) => (
                <tr key={p._id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-stone-900">{p.name}</div>
                    <div className="text-xs text-stone-500">
                      {p.sku} · {p.slug}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-stone-700">
                    {PRODUCT_TYPE_LABELS[p.productType]}
                  </td>
                  <td className="px-4 py-3">
                    <div>{formatPaiseToInr(p.mrpPaise)}</div>
                    {p.salePricePaise !== null && (
                      <div className="text-xs text-emerald-700">
                        Sale: {formatPaiseToInr(p.salePricePaise)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium capitalize text-stone-700">
                      {p.status}
                    </span>
                    {p.approvedBy && (
                      <div className="mt-1 text-xs text-stone-500">
                        by {p.approvedBy}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-stone-600">
                        {p.images.length} uploaded
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="max-w-44 text-xs"
                        onChange={(e) =>
                          void handleImageUpload(p._id, e.target.files?.[0])
                        }
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      {p.status === "draft" && (
                        <button
                          type="button"
                          onClick={() => void handleApprove(p._id)}
                          className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700"
                        >
                          Approve
                        </button>
                      )}
                      {p.status === "approved" && (
                        <button
                          type="button"
                          onClick={() => void handlePublishToggle(p._id, "publish")}
                          className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                        >
                          Publish
                        </button>
                      )}
                      {p.status === "published" && (
                        <button
                          type="button"
                          onClick={() =>
                            void handlePublishToggle(p._id, "unpublish")
                          }
                          className="rounded-md bg-stone-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-stone-700"
                        >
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
