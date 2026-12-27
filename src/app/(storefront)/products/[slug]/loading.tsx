export default function ProductDetailLoading() {
  return (
    <div className="grid gap-10 lg:grid-cols-2" aria-busy="true" aria-label="Loading product">
      <div className="aspect-square w-full animate-pulse rounded-2xl bg-stone-200" />
      <div className="space-y-4">
        <div className="h-5 w-32 animate-pulse rounded bg-stone-200" />
        <div className="h-9 w-3/4 animate-pulse rounded bg-stone-200" />
        <div className="h-20 w-full animate-pulse rounded bg-stone-200" />
        <div className="h-10 w-44 animate-pulse rounded bg-stone-200" />
        <div className="h-12 w-56 animate-pulse rounded bg-stone-200" />
      </div>
    </div>
  );
}
