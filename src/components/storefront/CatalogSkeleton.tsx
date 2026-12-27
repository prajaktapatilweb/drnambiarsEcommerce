export function CatalogSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading catalog">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-2xl border border-stone-200 bg-white"
        >
          <div className="aspect-square w-full animate-pulse bg-stone-200" />
          <div className="space-y-2.5 p-4">
            <div className="h-3 w-20 animate-pulse rounded bg-stone-200" />
            <div className="h-5 w-3/4 animate-pulse rounded bg-stone-200" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-stone-200" />
            <div className="h-6 w-28 animate-pulse rounded bg-stone-200 pt-2" />
          </div>
        </div>
      ))}
    </div>
  );
}
