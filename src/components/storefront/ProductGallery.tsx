"use client";

import Image from "next/image";
import { useState } from "react";
import type { IProductImage } from "@/models";

interface ProductGalleryProps {
  images: IProductImage[];
  productName: string;
}

export function ProductGallery({ images, productName }: ProductGalleryProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const current = images[selectedIndex] ?? images[0];

  return (
    <div className="space-y-3">
      <div className="aspect-square w-full overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
        {current ? (
          <Image
            src={current.path}
            alt={current.alt || productName}
            width={800}
            height={800}
            priority
            unoptimized
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-6 text-center text-sm text-stone-500">
            Product image pending client upload
          </div>
        )}
      </div>

      {images.length > 1 && (
        <div className="grid grid-cols-4 gap-2">
          {images.map((img, idx) => (
            <button
              key={img.path}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className={`aspect-square overflow-hidden rounded-lg border-2 bg-stone-100 ${
                idx === selectedIndex ? "border-emerald-700" : "border-transparent hover:border-stone-300"
              }`}
              aria-label={`View image ${idx + 1} of ${productName}`}
            >
              <Image
                src={img.path}
                alt={img.alt || productName}
                width={200}
                height={200}
                loading="lazy"
                unoptimized
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
