import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductGallery } from "@/components/storefront/ProductGallery";
import { ProductPurchaseActions } from "@/components/storefront/ProductPurchaseActions";
import { getPublicProductBySlug } from "@/lib/catalog";

export const dynamic = "force-dynamic";

interface ProductDetailPageProps {
  params: Promise<{ slug: string }>;
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { slug } = await params;
  const product = await getPublicProductBySlug(slug);

  // Strictly 404 for missing, draft, or approved (unpublished) products.
  if (!product) {
    notFound();
  }

  const typeLabel =
    product.productType === "ayurvedic_medicine" ? "Ayurvedic Medicine" : "FSSAI Food";

  return (
    <div className="space-y-10">
      <nav aria-label="Breadcrumb" className="text-xs text-stone-500">
        <Link href="/" className="hover:text-emerald-800">Home</Link>
        <span className="mx-2">/</span>
        <Link href="/catalog" className="hover:text-emerald-800">Catalog</Link>
        {product.categorySlug && (
          <>
            <span className="mx-2">/</span>
            <Link
              href={`/catalog?category=${encodeURIComponent(product.categorySlug)}`}
              className="hover:text-emerald-800"
            >
              {product.categoryName}
            </Link>
          </>
        )}
        <span className="mx-2">/</span>
        <span className="text-stone-800">{product.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2">
        <ProductGallery images={product.images} productName={product.name} />

        <div className="space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-900">
                {typeLabel}
              </span>
              <span className="text-stone-500">SKU: {product.sku}</span>
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">
              {product.name}
            </h1>
            {product.description && (
              <p className="mt-3 text-sm leading-relaxed text-stone-700">
                {product.description}
              </p>
            )}
          </div>

          <ProductPurchaseActions
            productId={product.id}
            productName={product.name}
            productMrpPaise={product.mrpPaise}
            productSalePricePaise={product.salePricePaise}
            productLowestPrior30dPaise={product.lowestPrior30dPaise}
            productInStock={product.inStock}
            productExpiryDate={product.nearestExpiryDate}
            variants={product.variants}
          />

          <div className="rounded-2xl border border-stone-200 bg-white p-5 text-sm">
            <h2 className="font-semibold text-stone-900">Pre-Purchase Disclosures</h2>
            <dl className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-stone-500">Country of Origin</dt>
                <dd className="font-medium text-stone-900">{product.countryOfOrigin}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Manufacturer</dt>
                <dd className="font-medium text-stone-900">{product.manufacturer}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Licence Number</dt>
                <dd className="font-medium text-stone-900">
                  {product.licenceNumber || "[Pending client]"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">HSN / GST</dt>
                <dd className="font-medium text-stone-900">
                  {product.hsnCode || "[Pending]"} · {product.gstPercent}% GST (incl.)
                </dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Payment Modes</dt>
                <dd className="font-medium text-stone-900">Prepaid only via Razorpay (no COD)</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Returns &amp; Delivery</dt>
                <dd className="font-medium text-stone-900">
                  <Link href="/shipping" className="text-emerald-800 hover:underline">Shipping</Link>
                  {" · "}
                  <Link href="/returns" className="text-emerald-800 hover:underline">Returns &amp; Refunds</Link>
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      <section className="grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="text-base font-semibold text-stone-900">Ingredients</h2>
          {product.ingredients.length === 0 ? (
            <p className="mt-2 text-sm text-stone-500">Ingredients list pending client data.</p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-sm text-stone-700">
              {product.ingredients.map((ing) => (
                <li key={`${ing.name}-${ing.quantity}`} className="flex justify-between gap-2">
                  <span>{ing.name}</span>
                  <span className="font-medium text-stone-900">{ing.quantity}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="text-base font-semibold text-stone-900">Dosage &amp; Usage</h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-700">
            {product.dosage || "Usage instructions pending client label copy."}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="text-base font-semibold text-stone-900">Warnings &amp; Storage</h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-700">
            {product.warnings || "Safety warnings pending client label copy."}
          </p>
        </div>
      </section>
    </div>
  );
}
