import { CatalogSkeleton } from "@/components/storefront/CatalogSkeleton";

export default function CatalogLoading() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-64 animate-pulse rounded bg-stone-200" />
      <CatalogSkeleton count={6} />
    </div>
  );
}
