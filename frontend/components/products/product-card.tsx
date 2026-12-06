"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ZoomIn } from "lucide-react";
import { formatPrice } from "@/lib/products";
import type { Product } from "@/types/product";
import { ProductZoomModal } from "./product-zoom-modal";

type ProductCardProps = {
  product: Product;
};

export function ProductCard({ product }: ProductCardProps) {
  const [isZoomOpen, setIsZoomOpen] = useState(false);

  // This tag follows the ticks in the admin panel, and nothing else. A piece
  // with neither tick simply wears no tag.
  const badgeLabel = product.isNewArrival
    ? "NEW"
    : product.featured
      ? "BESTSELLER"
      : null;

  const mrp = product.mrp;
  const discountPercent =
    mrp && mrp > product.price
      ? Math.round(((mrp - product.price) / mrp) * 100)
      : 0;

  // What the corner tag says: a running offer first, otherwise the saving.
  const saveLabel = product.offer?.label ?? (discountPercent > 0 ? `SAVE ${discountPercent}%` : null);

  const cardImages = [...new Set([product.image, ...(product.gallery || [])])];

  return (
    <>
      <article className="group flex h-full flex-col">
        <Link href={`/products/${product.slug}`} className="flex flex-1 flex-col">
          {/* The photograph, with its tags in the corners */}
          <div className="relative aspect-[3/4] w-full overflow-hidden bg-white">
            <div className="absolute left-0 top-2.5 z-10 flex flex-col items-start gap-1.5">
              {saveLabel ? (
                <span className="bg-[#8B0000] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                  {saveLabel}
                </span>
              ) : null}
              {badgeLabel ? (
                <span className="bg-brand-text px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#D4AF37]">
                  {badgeLabel}
                </span>
              ) : null}
            </div>

            {/* Quick Zoom Button */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsZoomOpen(true);
              }}
              aria-label="Quick Zoom Image"
              title="Quick Zoom Image"
              className="absolute right-2.5 top-2.5 z-20 grid h-7 w-7 place-items-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-md transition opacity-80 hover:opacity-100 hover:bg-gold-light hover:text-black shadow-sm"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>

            <Image
              src={product.image}
              alt={product.name}
              fill
              sizes="(min-width: 1024px) 28vw, 50vw"
              className={`object-contain transition-transform duration-500 group-hover:scale-105 ${
                product.inStock ? "" : "opacity-45 grayscale"
              }`}
            />

            {!product.inStock ? (
              <div className="absolute inset-x-0 bottom-0 bg-black/85 py-1.5 text-center text-[9px] font-bold uppercase tracking-widest text-white backdrop-blur-xs">
                Sold Out
              </div>
            ) : null}
          </div>

          {/* Name and price, centred beneath */}
          <div className="mt-3 flex flex-1 flex-col items-center text-center">
            <h3 className="line-clamp-2 min-h-[2.5rem] font-serif text-sm font-bold leading-snug text-brand-text sm:text-base">
              {product.name}
            </h3>

            <p className="mt-1.5 flex flex-wrap items-baseline justify-center gap-x-2">
              <span className="text-sm font-bold text-brand-ruby sm:text-base">
                {formatPrice(product.price)}
              </span>
              {discountPercent > 0 ? (
                <span className="text-xs text-brand-muted line-through">{formatPrice(mrp!)}</span>
              ) : null}
            </p>
          </div>

          {/* The card opens the piece, where the size and colour are chosen. */}
          <span className="mt-3 block w-full border border-brand-text bg-brand-text py-2.5 text-center text-[11px] font-bold uppercase tracking-luxury text-[#D4AF37] transition-colors group-hover:bg-transparent group-hover:text-brand-text">
            Choose options
          </span>
        </Link>
      </article>

      <ProductZoomModal
        alt={product.name}
        images={cardImages}
        isOpen={isZoomOpen}
        onClose={() => setIsZoomOpen(false)}
      />
    </>
  );
}
