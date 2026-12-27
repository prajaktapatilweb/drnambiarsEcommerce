import Link from "next/link";
import { ProductCard } from "@/components/storefront/ProductCard";
import { getPublicCatalogProducts, getPublicCategories } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [categories, featured] = await Promise.all([
    getPublicCategories(),
    getPublicCatalogProducts({ page: 1, limit: 6 }),
  ]);

  return (
    <div className="space-y-12">
      <section className="rounded-3xl border border-emerald-900/10 bg-emerald-950 px-6 py-14 text-stone-50 sm:px-12 sm:py-20">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-200">
          Made in India · Official Store
        </p>
        <h1 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight sm:text-5xl">
          Dr. Nambiar&apos;s Ayurvedic Oils &amp; Herbal Teas
        </h1>
        <p className="mt-4 max-w-xl text-sm text-emerald-100/90 sm:text-base">
          Browse our published catalog with transparent GST-inclusive pricing, batch &amp; expiry
          disclosures, and prepaid checkout across India (18+ customers only).
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link
            href="/catalog"
            className="rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50"
          >
            Browse Catalog
          </Link>
          <Link
            href="/about"
            className="rounded-full border border-emerald-300/40 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
          >
            About Dr. Nambiar&apos;s
          </Link>
        </div>
      </section>

      {categories.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold tracking-tight text-stone-900">Shop by Category</h2>
          <div className="flex flex-wrap gap-3">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/catalog?category=${encodeURIComponent(cat.slug)}`}
                className="rounded-full border border-stone-300 bg-white px-5 py-2 text-sm font-medium text-stone-800 transition hover:border-emerald-700 hover:text-emerald-900"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold tracking-tight text-stone-900">Featured Products</h2>
          <Link href="/catalog" className="text-sm font-medium text-emerald-800 hover:underline">
            View all
          </Link>
        </div>

        {featured.error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
            {featured.error}
          </div>
        ) : featured.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <h3 className="text-base font-semibold text-stone-900">
              No published products yet
            </h3>
            <p className="mt-1.5 text-sm text-stone-600">
              Products appear here only after a named approver reviews and publishes them in Admin
              (draft and approved products remain hidden).
            </p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
