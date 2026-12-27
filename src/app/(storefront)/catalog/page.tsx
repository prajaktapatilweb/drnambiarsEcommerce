import Link from "next/link";
import { ProductCard } from "@/components/storefront/ProductCard";
import { getPublicCatalogProducts, getPublicCategories } from "@/lib/catalog";

export const dynamic = "force-dynamic";

interface CatalogPageProps {
  searchParams: Promise<{
    category?: string;
    q?: string;
    page?: string;
  }>;
}

export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const params = await searchParams;
  const activeCategory = params.category?.trim() ?? "";
  const activeQuery = params.q?.trim() ?? "";
  const parsedPage = Number.parseInt(params.page ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const [categories, catalog] = await Promise.all([
    getPublicCategories(),
    getPublicCatalogProducts({
      categorySlug: activeCategory,
      q: activeQuery,
      page,
      limit: 12,
    }),
  ]);

  function buildPageHref(targetPage: number): string {
    const sp = new URLSearchParams();
    if (activeCategory) sp.set("category", activeCategory);
    if (activeQuery) sp.set("q", activeQuery);
    sp.set("page", String(targetPage));
    return `/catalog?${sp.toString()}`;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-stone-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">
            Product Catalog
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Showing published products only. All prices are GST-inclusive in INR.
          </p>
        </div>

        <form action="/catalog" method="GET" className="flex gap-2" role="search">
          {activeCategory && <input type="hidden" name="category" value={activeCategory} />}
          <label htmlFor="catalog-search" className="sr-only">
            Search catalog
          </label>
          <input
            id="catalog-search"
            type="search"
            name="q"
            defaultValue={activeQuery}
            placeholder="Search by name or SKU..."
            className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm focus:border-emerald-700 focus:outline-none sm:w-64"
          />
          <button
            type="submit"
            className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900"
          >
            Search
          </button>
        </form>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={activeQuery ? `/catalog?q=${encodeURIComponent(activeQuery)}` : "/catalog"}
          className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
            !activeCategory
              ? "border-emerald-800 bg-emerald-800 text-white"
              : "border-stone-300 bg-white text-stone-700 hover:border-emerald-700"
          }`}
        >
          All
        </Link>
        {categories.map((cat) => {
          const isSelected = activeCategory === cat.slug;
          const sp = new URLSearchParams();
          sp.set("category", cat.slug);
          if (activeQuery) sp.set("q", activeQuery);
          return (
            <Link
              key={cat.id}
              href={`/catalog?${sp.toString()}`}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
                isSelected
                  ? "border-emerald-800 bg-emerald-800 text-white"
                  : "border-stone-300 bg-white text-stone-700 hover:border-emerald-700"
              }`}
            >
              {cat.name}
            </Link>
          );
        })}
      </div>

      {catalog.error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {catalog.error}
        </div>
      ) : catalog.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <h2 className="text-base font-semibold text-stone-900">No matching products found</h2>
          <p className="mt-1.5 text-sm text-stone-600">
            Try clearing filters or check back once products are approved and published.
          </p>
          {(activeCategory || activeQuery) && (
            <Link
              href="/catalog"
              className="mt-4 inline-block rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
            >
              Reset filters
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {catalog.items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          {catalog.totalPages > 1 && (
            <nav
              aria-label="Pagination"
              className="flex items-center justify-center gap-3 pt-4 text-sm"
            >
              {page > 1 ? (
                <Link
                  href={buildPageHref(page - 1)}
                  className="rounded-lg border border-stone-300 bg-white px-4 py-2 font-medium text-stone-800 hover:bg-stone-50"
                >
                  Previous
                </Link>
              ) : (
                <span className="rounded-lg border border-stone-200 px-4 py-2 text-stone-400">
                  Previous
                </span>
              )}
              <span className="text-stone-600">
                Page {catalog.page} of {catalog.totalPages}
              </span>
              {page < catalog.totalPages ? (
                <Link
                  href={buildPageHref(page + 1)}
                  className="rounded-lg border border-stone-300 bg-white px-4 py-2 font-medium text-stone-800 hover:bg-stone-50"
                >
                  Next
                </Link>
              ) : (
                <span className="rounded-lg border border-stone-200 px-4 py-2 text-stone-400">
                  Next
                </span>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
