"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toUrlSlug } from "@/lib/form-helpers";

interface CategoryRow {
  _id: string;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

export default function AdminCategoriesPage() {
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState("0");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/categories");
      const json = (await res.json()) as { data?: CategoryRow[]; error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load categories");
      setRows(json.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load categories");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/categories")
      .then(async (res) => {
        const json = (await res.json()) as { data?: CategoryRow[]; error?: { message: string } };
        if (!res.ok) throw new Error(json.error?.message ?? "Failed to load categories");
        if (active) setRows(json.data ?? []);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load categories");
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
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          description,
          sortOrder: Number.parseInt(sortOrder, 10) || 0,
        }),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Create failed");
      setName("");
      setSlug("");
      setSlugManuallyEdited(false);
      setDescription("");
      setSortOrder("0");
      setMessage("Category created and catalog cache invalidated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    }
  }

  async function handleDelete(id: string) {
    setMessage(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/categories/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = (await res.json()) as { error?: { message: string } };
        throw new Error(json.error?.message ?? "Delete failed");
      }
      setMessage("Category deleted.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Categories</h1>

      {message && <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <form onSubmit={handleCreate} className="grid gap-4 rounded-xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="category-name" className="text-xs font-medium text-stone-700">
            Category Name <span className="text-red-600">*</span>
          </label>
          <input
            id="category-name"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            placeholder="e.g. Herbal Oils"
            value={name}
            onChange={(e) => {
              const nextName = e.target.value;
              setName(nextName);
              if (!slugManuallyEdited) {
                setSlug(toUrlSlug(nextName));
              }
            }}
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="category-slug" className="text-xs font-medium text-stone-700">
            URL Slug <span className="text-red-600">*</span>
          </label>
          <input
            id="category-slug"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            placeholder="e.g. herbal-oils"
            value={slug}
            onChange={(e) => {
              setSlugManuallyEdited(true);
              setSlug(e.target.value);
            }}
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="category-description" className="text-xs font-medium text-stone-700">
            Description <span className="font-normal text-stone-400">Optional</span>
          </label>
          <input
            id="category-description"
            className="rounded-md border border-stone-300 px-3 py-2 text-sm"
            placeholder="Short description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="flex items-end gap-2">
          <div className="flex w-28 flex-col gap-1">
            <label htmlFor="category-sort-order" className="text-xs font-medium text-stone-700">
              Display Order
            </label>
            <input
              id="category-sort-order"
              className="rounded-md border border-stone-300 px-3 py-2 text-sm"
              type="number"
              min={0}
              placeholder="0"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="flex-1 rounded-md bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900"
          >
            Add Category
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          <thead className="bg-stone-50 text-left font-medium text-stone-600">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Sort</th>
              <th className="px-4 py-3">Active</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-stone-500">
                  Loading...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-stone-500">
                  No categories yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row._id}>
                  <td className="px-4 py-3 font-medium">{row.name}</td>
                  <td className="px-4 py-3 text-stone-600">{row.slug}</td>
                  <td className="px-4 py-3">{row.sortOrder}</td>
                  <td className="px-4 py-3">{row.isActive ? "Yes" : "No"}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDelete(row._id)}
                      className="text-xs font-medium text-red-700 hover:underline"
                    >
                      Delete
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
