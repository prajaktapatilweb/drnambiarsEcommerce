"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { MarkdownDescriptionField } from "@/components/admin/products/MarkdownDescriptionField";
import {
  ProductImageDropzone,
  type QueuedProductImage,
} from "@/components/admin/products/ProductImageDropzone";
import { parseInrToPaise, toUrlSlug } from "@/lib/form-helpers";

interface CategoryOption {
  _id: string;
  name: string;
}

interface IngredientDraft {
  id: string;
  name: string;
  quantity: string;
}

type SubmitIntent = "redirect" | "add_another";

const GST_PRESETS = [0, 5, 12, 18] as const;

function makeRowId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function emptyIngredientRow(): IngredientDraft {
  return { id: makeRowId(), name: "", quantity: "" };
}

function PillToggle({
  id,
  checked,
  onChange,
  label,
  disabled = false,
}: {
  id: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label
      htmlFor={id}
      className={`inline-flex items-center gap-2.5 text-sm text-stone-700 ${
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
      }`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span className="relative h-5 w-9 rounded-full bg-stone-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:bg-emerald-700 peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-700/40" />
      <span>{label}</span>
    </label>
  );
}

export function AddProductForm() {
  const router = useRouter();
  const submitIntentRef = useRef<SubmitIntent>("redirect");

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);

  // Left column state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<QueuedProductImage[]>([]);

  // Right column — Card 1: Product Details
  const [isActive, setIsActive] = useState(true);
  const [sku, setSku] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [productType, setProductType] = useState<"ayurvedic_medicine" | "food">(
    "ayurvedic_medicine"
  );
  const [manufacturer, setManufacturer] = useState("Dr. Nambiar (Placeholder)");

  // Right column — Card 2: Product Pricing
  const [mrpInr, setMrpInr] = useState("499");
  const [salePriceInr, setSalePriceInr] = useState("");
  const [gstPercent, setGstPercent] = useState("12");
  const [allowCouponOnSale, setAllowCouponOnSale] = useState(false);

  // Right column — Card 3: Collapsible Compliance & Label Details
  const [complianceOpen, setComplianceOpen] = useState(false);
  const [licenceNumber, setLicenceNumber] = useState("");
  const [hsnCode, setHsnCode] = useState("");
  const [countryOfOrigin, setCountryOfOrigin] = useState("India");
  const [dosage, setDosage] = useState("");
  const [warnings, setWarnings] = useState("");
  const [ingredients, setIngredients] = useState<IngredientDraft[]>([
    emptyIngredientRow(),
  ]);

  // Submission feedback
  const [submitting, setSubmitting] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [partialCreatedSku, setPartialCreatedSku] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/categories")
      .then(async (res) => {
        const json = (await res.json()) as {
          data?: CategoryOption[];
          error?: { message: string };
        };
        if (!res.ok) {
          throw new Error(json.error?.message ?? "Failed to load categories");
        }
        if (!active) return;
        const cats = json.data ?? [];
        setCategories(cats);
        if (cats[0]) {
          setCategoryId((prev) => prev || cats[0]?._id || "");
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load categories");
        }
      })
      .finally(() => {
        if (active) setLoadingCategories(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const discountPreview = useMemo(() => {
    const mrpPaise = parseInrToPaise(mrpInr);
    if (!salePriceInr.trim()) return { error: null as string | null, percent: null as number | null };
    const salePaise = parseInrToPaise(salePriceInr);
    if (mrpPaise === null || salePaise === null) {
      return { error: "Enter valid INR amounts (up to 2 decimals).", percent: null };
    }
    if (salePaise > mrpPaise) {
      return { error: "Sale price cannot exceed MRP.", percent: null };
    }
    if (mrpPaise === 0) return { error: null, percent: null };
    const pct = Math.round(((mrpPaise - salePaise) / mrpPaise) * 100);
    return { error: null, percent: pct > 0 ? pct : null };
  }, [mrpInr, salePriceInr]);

  const filledComplianceCount = useMemo(() => {
    let count = 0;
    if (licenceNumber.trim()) count += 1;
    if (hsnCode.trim()) count += 1;
    if (countryOfOrigin.trim() && countryOfOrigin.trim() !== "India") count += 1;
    if (dosage.trim()) count += 1;
    if (warnings.trim()) count += 1;
    if (ingredients.some((row) => row.name.trim() && row.quantity.trim())) count += 1;
    return count;
  }, [licenceNumber, hsnCode, countryOfOrigin, dosage, warnings, ingredients]);

  function resetForm() {
    for (const img of images) {
      URL.revokeObjectURL(img.previewUrl);
    }
    setName("");
    setSlug("");
    setSlugManuallyEdited(false);
    setDescription("");
    setImages([]);
    setIsActive(true);
    setSku("");
    setSalePriceInr("");
    setAllowCouponOnSale(false);
    setLicenceNumber("");
    setHsnCode("");
    setCountryOfOrigin("India");
    setDosage("");
    setWarnings("");
    setIngredients([emptyIngredientRow()]);
    setPartialCreatedSku(null);
  }

  function handleAddIngredient() {
    setIngredients((prev) => [...prev, emptyIngredientRow()]);
  }

  function handleUpdateIngredient(
    id: string,
    field: "name" | "quantity",
    value: string
  ) {
    setIngredients((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  }

  function handleRemoveIngredient(id: string) {
    setIngredients((prev) => {
      if (prev.length <= 1) return [emptyIngredientRow()];
      return prev.filter((row) => row.id !== id);
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;

    setError(null);
    setSuccessBanner(null);
    setPartialCreatedSku(null);

    const trimmedName = name.trim();
    const trimmedSlug = slug.trim().toLowerCase();
    const trimmedSku = sku.trim().toUpperCase();
    const trimmedManufacturer = manufacturer.trim();
    const trimmedCountry = countryOfOrigin.trim() || "India";

    if (trimmedName.length < 2) {
      setError("Product name must be at least 2 characters.");
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmedSlug)) {
      setError("URL slug must use lowercase letters, numbers, and hyphens only.");
      return;
    }
    if (!/^[A-Z0-9][A-Z0-9-_]{1,39}$/.test(trimmedSku)) {
      setError("SKU must be 2–40 chars (A–Z, 0–9, hyphen, or underscore).");
      return;
    }
    if (!categoryId) {
      setError("Please select a category.");
      return;
    }
    if (trimmedManufacturer.length < 2) {
      setError("Manufacturer name must be at least 2 characters.");
      return;
    }

    const parsedMrpPaise = parseInrToPaise(mrpInr);
    if (parsedMrpPaise === null) {
      setError("Enter a valid MRP in ₹ (up to 2 decimal places).");
      return;
    }

    let parsedSalePaise: number | null = null;
    if (salePriceInr.trim()) {
      parsedSalePaise = parseInrToPaise(salePriceInr);
      if (parsedSalePaise === null) {
        setError("Enter a valid Sale Price in ₹ (up to 2 decimal places).");
        return;
      }
      if (parsedSalePaise > parsedMrpPaise) {
        setError("Sale price cannot be higher than MRP.");
        return;
      }
    }

    const parsedGst = Number(gstPercent);
    if (!Number.isFinite(parsedGst) || parsedGst < 0 || parsedGst > 28) {
      setError("GST rate must be between 0% and 28%.");
      return;
    }

    const hasPartialIngredient = ingredients.some(
      (row) =>
        (row.name.trim().length > 0) !== (row.quantity.trim().length > 0)
    );
    if (hasPartialIngredient) {
      setComplianceOpen(true);
      setError("Complete both name and quantity for each ingredient row, or leave it blank.");
      return;
    }

    const cleanedIngredients = ingredients
      .filter((row) => row.name.trim() && row.quantity.trim())
      .map((row) => ({
        name: row.name.trim(),
        quantity: row.quantity.trim(),
      }));

    const payload: Record<string, unknown> = {
      name: trimmedName,
      slug: trimmedSlug,
      sku: trimmedSku,
      categoryId,
      productType,
      manufacturer: trimmedManufacturer,
      countryOfOrigin: trimmedCountry,
      gstPercent: parsedGst,
      mrpPaise: parsedMrpPaise,
      salePricePaise: parsedSalePaise,
      allowCouponOnSale,
      isActive,
    };

    if (description.trim()) payload.description = description.trim();
    if (licenceNumber.trim()) payload.licenceNumber = licenceNumber.trim();
    if (hsnCode.trim()) payload.hsnCode = hsnCode.trim();
    if (dosage.trim()) payload.dosage = dosage.trim();
    if (warnings.trim()) payload.warnings = warnings.trim();
    if (cleanedIngredients.length > 0) payload.ingredients = cleanedIngredients;

    setSubmitting(true);
    setProgressText("Creating draft product...");

    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        data?: { _id?: string; sku?: string };
        error?: { message: string };
      };
      if (!res.ok) {
        throw new Error(json.error?.message ?? "Failed to create product");
      }

      const createdId = json.data?._id;
      const createdSku = json.data?.sku ?? trimmedSku;
      const uploadFailures: string[] = [];

      if (images.length > 0 && createdId) {
        for (let i = 0; i < images.length; i += 1) {
          const item = images[i];
          if (!item) continue;
          setProgressText(`Uploading image ${i + 1} of ${images.length}...`);

          const formData = new FormData();
          formData.append("file", item.file);
          formData.append("alt", item.alt.trim() || trimmedName);

          const imgRes = await fetch(`/api/admin/products/${createdId}/images`, {
            method: "POST",
            body: formData,
          });
          if (!imgRes.ok) {
            const imgJson = (await imgRes.json().catch(() => ({}))) as {
              error?: { message: string };
            };
            uploadFailures.push(
              `${item.file.name}: ${imgJson.error?.message ?? "upload failed"}`
            );
          }
        }
      }

      if (uploadFailures.length > 0) {
        setPartialCreatedSku(createdSku);
        setError(
          `Draft product ${createdSku} was created, but ${uploadFailures.length} image(s) failed to upload (${uploadFailures.join("; ")}). You can upload them from the Products list without re-creating the product.`
        );
        return;
      }

      if (submitIntentRef.current === "add_another") {
        resetForm();
        setSuccessBanner(
          `Draft product ${createdSku} created${
            images.length > 0 ? ` with ${images.length} image(s)` : ""
          }. Ready for the next product.`
        );
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      router.push(`/admin/products?created=${encodeURIComponent(createdSku)}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setSubmitting(false);
      setProgressText(null);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Compact Crema-style heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/products"
            className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 transition-colors hover:text-emerald-800"
          >
            <span aria-hidden="true">←</span> Back to Products
          </Link>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-stone-900 sm:text-2xl">
            Create a new product
          </h1>
        </div>

        {progressText && (
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-600" />
            {progressText}
          </span>
        )}
      </div>

      {successBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <span>{successBanner}</span>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-xs font-semibold text-emerald-800 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <p>{error}</p>
          {partialCreatedSku && (
            <Link
              href={`/admin/products?created=${encodeURIComponent(partialCreatedSku)}`}
              className="mt-2 inline-block text-xs font-semibold text-red-800 underline"
            >
              Go to Products list →
            </Link>
          )}
        </div>
      )}

      {/* 2-column Crema layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column (~66%): single tall card */}
        <div className="lg:col-span-8">
          <div className="space-y-6 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm sm:p-6">
            {/* Product Name + Slug */}
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="product-name"
                  className="text-sm font-medium text-stone-800"
                >
                  Product Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="product-name"
                  type="text"
                  required
                  disabled={submitting}
                  maxLength={160}
                  placeholder="Product Name (e.g. Ortho Myline Oil)"
                  value={name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setName(nextName);
                    if (!slugManuallyEdited) {
                      setSlug(toUrlSlug(nextName));
                    }
                  }}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700/20 disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="product-slug"
                    className="text-xs font-medium text-stone-600"
                  >
                    URL Slug <span className="text-red-600">*</span>
                  </label>
                  <span className="truncate text-[11px] text-stone-400">
                    drnambiars.com/products/
                    <span className="font-medium text-stone-600">
                      {slug || "your-product"}
                    </span>
                  </span>
                </div>
                <input
                  id="product-slug"
                  type="text"
                  required
                  disabled={submitting}
                  maxLength={140}
                  placeholder="e.g. ortho-myline-oil"
                  value={slug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setSlug(e.target.value);
                  }}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-800 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700/20 disabled:opacity-60"
                />
              </div>
            </div>

            {/* Description* Markdown editor */}
            <MarkdownDescriptionField
              value={description}
              onChange={setDescription}
            />

            {/* Images dashed dropzone */}
            <ProductImageDropzone
              images={images}
              onChange={setImages}
              disabled={submitting}
            />
          </div>
        </div>

        {/* Right column (~33%): stacked cards */}
        <div className="space-y-5 lg:col-span-4 lg:sticky lg:top-20 lg:self-start">
          {/* Card 1: Product Details */}
          <section className="space-y-4 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-stone-900">
                Product Details
              </h2>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/80">
                Draft
              </span>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2">
              <PillToggle
                id="product-active"
                checked={isActive}
                onChange={setIsActive}
                label="Active"
                disabled={submitting}
              />
              <span className="text-[11px] text-stone-400">
                Needs approval to publish
              </span>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="product-sku"
                className="text-xs font-medium text-stone-600"
              >
                Product SKU <span className="text-red-600">*</span>
              </label>
              <input
                id="product-sku"
                type="text"
                required
                disabled={submitting}
                maxLength={40}
                placeholder="Product SKU (e.g. ORTHO-OIL-100)"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm uppercase text-stone-900 placeholder:normal-case placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700/20 disabled:opacity-60"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="product-category"
                className="text-xs font-medium text-stone-600"
              >
                Category <span className="text-red-600">*</span>
              </label>
              {loadingCategories ? (
                <div className="h-9 animate-pulse rounded-lg bg-stone-100" />
              ) : categories.length === 0 ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  No categories found.{" "}
                  <Link href="/admin/categories" className="font-semibold underline">
                    Create a category first
                  </Link>
                  .
                </p>
              ) : (
                <select
                  id="product-category"
                  required
                  disabled={submitting}
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700/20 disabled:opacity-60"
                >
                  <option value="">Select category</option>
                  {categories.map((cat) => (
                    <option key={cat._id} value={cat._id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="product-type"
                className="text-xs font-medium text-stone-600"
              >
                Product Type <span className="text-red-600">*</span>
              </label>
              <select
                id="product-type"
                disabled={submitting}
                value={productType}
                onChange={(e) =>
                  setProductType(
                    e.target.value as "ayurvedic_medicine" | "food"
                  )
                }
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700/20 disabled:opacity-60"
              >
                <option value="ayurvedic_medicine">Ayurvedic Medicine</option>
                <option value="food">FSSAI Food</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="product-manufacturer"
                className="text-xs font-medium text-stone-600"
              >
                Manufacturer <span className="text-red-600">*</span>
              </label>
              <input
                id="product-manufacturer"
                type="text"
                required
                disabled={submitting}
                maxLength={160}
                placeholder="Manufacturer name"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700/20 disabled:opacity-60"
              />
            </div>
          </section>

          {/* Card 2: Product Pricing */}
          <section className="space-y-4 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-stone-900">
              Product Pricing
            </h2>

            <div className="space-y-1.5">
              <label
                htmlFor="product-mrp"
                className="text-xs font-medium text-stone-600"
              >
                MRP <span className="text-red-600">*</span>
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-stone-500">
                  ₹
                </span>
                <input
                  id="product-mrp"
                  type="number"
                  required
                  disabled={submitting}
                  min={0}
                  step="0.01"
                  placeholder="499"
                  value={mrpInr}
                  onChange={(e) => setMrpInr(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 bg-white py-2 pl-7 pr-3 text-sm tabular-nums text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700/20 disabled:opacity-60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="product-sale-price"
                  className="text-xs font-medium text-stone-600"
                >
                  Sale Price{" "}
                  <span className="font-normal text-stone-400">Optional</span>
                </label>
                {discountPreview.percent !== null && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    {discountPreview.percent}% off MRP
                  </span>
                )}
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-stone-500">
                  ₹
                </span>
                <input
                  id="product-sale-price"
                  type="number"
                  disabled={submitting}
                  min={0}
                  step="0.01"
                  placeholder="399"
                  value={salePriceInr}
                  onChange={(e) => setSalePriceInr(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 bg-white py-2 pl-7 pr-3 text-sm tabular-nums text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700/20 disabled:opacity-60"
                />
              </div>
              {discountPreview.error && (
                <p className="text-xs text-red-600">{discountPreview.error}</p>
              )}
            </div>

            <div className="rounded-lg bg-stone-50 px-3 py-2.5">
              <PillToggle
                id="product-coupon-sale"
                checked={allowCouponOnSale}
                onChange={setAllowCouponOnSale}
                label="Allow coupon on sale price"
                disabled={submitting}
              />
              <p className="mt-1.5 text-[11px] text-stone-500">
                All prices are GST-inclusive and stored server-side in integer paise.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="product-gst"
                  className="text-xs font-medium text-stone-600"
                >
                  GST Rate (%) <span className="text-red-600">*</span>
                </label>
                <div className="flex items-center gap-1">
                  {GST_PRESETS.map((rate) => {
                    const active = Number(gstPercent) === rate;
                    return (
                      <button
                        key={rate}
                        type="button"
                        disabled={submitting}
                        onClick={() => setGstPercent(String(rate))}
                        className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                          active
                            ? "bg-emerald-800 text-white"
                            : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                        }`}
                      >
                        {rate}%
                      </button>
                    );
                  })}
                </div>
              </div>
              <input
                id="product-gst"
                type="number"
                required
                disabled={submitting}
                min={0}
                max={28}
                step="0.01"
                value={gstPercent}
                onChange={(e) => setGstPercent(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm tabular-nums text-stone-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700/20 disabled:opacity-60"
              />
            </div>
          </section>

          {/* Card 3: Collapsible Compliance & Label Details */}
          <section className="rounded-2xl border border-stone-200/80 bg-white shadow-sm">
            <button
              type="button"
              aria-expanded={complianceOpen}
              onClick={() => setComplianceOpen((prev) => !prev)}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
            >
              <div>
                <h2 className="text-sm font-semibold text-stone-900">
                  Compliance &amp; Label Details
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  {filledComplianceCount > 0
                    ? `${filledComplianceCount} section(s) filled`
                    : "Optional · Licence, HSN, dosage & ingredients"}
                </p>
              </div>
              <svg
                className={`h-4 w-4 shrink-0 text-stone-500 transition-transform ${
                  complianceOpen ? "rotate-180" : ""
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.5 8.25l-7.5 7.5-7.5-7.5"
                />
              </svg>
            </button>

            {complianceOpen && (
              <div className="space-y-4 border-t border-stone-100 px-5 pb-5 pt-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="product-licence"
                      className="text-xs font-medium text-stone-600"
                    >
                      Licence Number
                    </label>
                    <input
                      id="product-licence"
                      type="text"
                      disabled={submitting}
                      maxLength={100}
                      placeholder="AYUSH / FSSAI"
                      value={licenceNumber}
                      onChange={(e) => setLicenceNumber(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="product-hsn"
                      className="text-xs font-medium text-stone-600"
                    >
                      HSN Code
                    </label>
                    <input
                      id="product-hsn"
                      type="text"
                      disabled={submitting}
                      maxLength={20}
                      placeholder="e.g. 30049011"
                      value={hsnCode}
                      onChange={(e) => setHsnCode(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="product-origin"
                    className="text-xs font-medium text-stone-600"
                  >
                    Country of Origin
                  </label>
                  <input
                    id="product-origin"
                    type="text"
                    disabled={submitting}
                    maxLength={80}
                    value={countryOfOrigin}
                    onChange={(e) => setCountryOfOrigin(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="product-dosage"
                    className="text-xs font-medium text-stone-600"
                  >
                    Dosage / Usage Instructions
                  </label>
                  <textarea
                    id="product-dosage"
                    rows={2}
                    disabled={submitting}
                    maxLength={1000}
                    placeholder="Directions for use..."
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="product-warnings"
                    className="text-xs font-medium text-stone-600"
                  >
                    Warnings / Precautions
                  </label>
                  <textarea
                    id="product-warnings"
                    rows={2}
                    disabled={submitting}
                    maxLength={1500}
                    placeholder="Storage notes or precautions..."
                    value={warnings}
                    onChange={(e) => setWarnings(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                {/* Crema-style key/value repeatable rows with solid Add New button */}
                <div className="space-y-2.5 border-t border-stone-100 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-stone-800">
                      Ingredients
                    </span>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleAddIngredient}
                      className="rounded-lg bg-emerald-800 px-3 py-1 text-xs font-medium text-white shadow-sm hover:bg-emerald-900 disabled:opacity-60"
                    >
                      Add New
                    </button>
                  </div>

                  <div className="space-y-2">
                    {ingredients.map((row) => (
                      <div key={row.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          disabled={submitting}
                          maxLength={120}
                          placeholder="Ingredient"
                          value={row.name}
                          onChange={(e) =>
                            handleUpdateIngredient(row.id, "name", e.target.value)
                          }
                          className="w-1/2 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
                        />
                        <input
                          type="text"
                          disabled={submitting}
                          maxLength={60}
                          placeholder="Quantity"
                          value={row.quantity}
                          onChange={(e) =>
                            handleUpdateIngredient(
                              row.id,
                              "quantity",
                              e.target.value
                            )
                          }
                          className="w-1/2 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
                        />
                        {ingredients.length > 1 && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleRemoveIngredient(row.id)}
                            aria-label="Remove ingredient row"
                            className="shrink-0 rounded-md p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Right-aligned Crema-style footer action row */}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-stone-200 pt-5">
        <Link
          href="/admin/products"
          className="rounded-lg px-4 py-2 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={submitting}
          onClick={() => {
            submitIntentRef.current = "add_another";
          }}
          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Create &amp; Add Another
        </button>
        <button
          type="submit"
          disabled={submitting}
          onClick={() => {
            submitIntentRef.current = "redirect";
          }}
          className="rounded-lg bg-emerald-800 px-5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Saving..." : "Add Product"}
        </button>
      </div>
    </form>
  );
}
