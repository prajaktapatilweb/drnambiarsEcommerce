import Image from "next/image";
import Link from "next/link";
import type { PublicProductCardDTO } from "@/lib/catalog";
import { formatPaiseToInr } from "@/lib/pricing";

interface ProductCardProps {
  product: PublicProductCardDTO;
}

export function ProductCard({ product }: ProductCardProps) {
  const isReduced =
    product.salePricePaise !== null && product.salePricePaise < product.mrpPaise;
  const displayPrice = isReduced ? product.salePricePaise! : product.mrpPaise;

  return (
    <Link
      href={`/products/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:border-emerald-700"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-stone-100">
        {product.primaryImage ? (
          <Image
            src={product.primaryImage.path}
            alt={product.primaryImage.alt}
            width={600}
            height={600}
            loading="lazy"
            unoptimized
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs font-medium text-stone-500">
            Product image pending
          </div>
        )}
        {!product.inStock && (
          <span className="absolute left-3 top-3 rounded-full bg-stone-900/80 px-2.5 py-0.5 text-xs font-medium text-white">
            Out of stock
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="text-xs font-medium uppercase tracking-wide text-emerald-800">
          {product.categoryName}
        </div>
        <h3 className="mt-1 line-clamp-2 text-base font-semibold text-stone-900">
          {product.name}
        </h3>
        <div className="mt-1 text-xs text-stone-500">
          Origin: {product.countryOfOrigin} · Incl. GST
        </div>

        <div className="mt-auto pt-3">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-semibold text-stone-950">
              {formatPaiseToInr(displayPrice)}
            </span>
            {isReduced && (
              <span className="text-sm text-stone-500 line-through">
                {formatPaiseToInr(product.mrpPaise)}
              </span>
            )}
          </div>
          {isReduced && product.lowestPrior30dPaise !== null && (
            <p className="mt-1 text-xs text-stone-600">
              Lowest in 30 days: {formatPaiseToInr(product.lowestPrior30dPaise)}
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}
