"use client";

import { useState } from "react";
import { AddToCartButton } from "@/components/products/add-to-cart-button";
import { ColourOptions } from "@/components/products/colour-options";
import { ProductGallery } from "@/components/products/product-gallery";
import { ProductInfoTabs } from "@/components/products/product-info-tabs";
import { ShareButton } from "@/components/products/share-button";
import { formatPrice } from "@/lib/products";
import type { Product } from "@/types/product";

/**
 * The top of a product page, with its colours switched in place.
 *
 * Each colour is its own piece in the shop — its own photographs, price,
 * description and shelf — but a client should not feel they have left the page
 * by choosing one. So all the colours are loaded together, and picking one swaps
 * the photographs, price, description and the piece that goes into the bag,
 * right where the client is. The address bar follows, so a refresh, a shared
 * link or the back button all still land on the colour that was chosen.
 */
export function ProductColourSwitch({
  options,
  initialId,
  adminUrl = null
}: {
  /** Every colour of this design, the one being viewed included. One entry when there are no other colours. */
  options: Product[];
  initialId: string;
  /** The admin panel's address, given only to the shop's own admin account. */
  adminUrl?: string | null;
}) {
  const [selectedId, setSelectedId] = useState(initialId);
  const product = options.find((item) => item.id === selectedId) ?? options[0];

  function choose(id: string) {
    if (id === selectedId) return;
    const next = options.find((item) => item.id === id);
    if (!next) return;
    setSelectedId(id);
    // replaceState, not a navigation: nothing reloads and the page stays put,
    // yet the link in the address bar is this colour's own.
    window.history.replaceState(window.history.state, "", `/products/${next.slug}`);
  }

  // The main image may be updated independently from an existing gallery.
  // Always render it first so the product page matches the catalogue card.
  const productImages = [...new Set([product.image, ...product.gallery])];

  return (
    <>
      <section className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr]">
        <ProductGallery key={product.id} alt={product.name} images={productImages} />
        <div className="lg:sticky lg:top-28 lg:h-fit">
          <div className="flex items-center justify-end gap-4">
            {adminUrl ? (
              // Follows the colour on show, so it always opens the piece being read.
              <a
                className="text-[0.7rem] font-bold uppercase tracking-luxury text-brand-gold underline underline-offset-4 transition hover:text-brand-text"
                href={`${adminUrl}/?edit=${encodeURIComponent(product.id)}`}
                rel="noopener noreferrer"
                target="_blank"
              >
                Edit this product
              </a>
            ) : null}
            <ShareButton path={`/products/${product.slug}`} title={product.name} />
          </div>
          <h1 className="mt-3 font-serif text-[1.35rem] leading-snug text-porcelain sm:mt-4 sm:text-3xl lg:text-5xl">
            {product.name}
          </h1>
          {/* The MRP is only shown when the shop has set one that is genuinely
              higher; otherwise the price stands on its own. */}
          <div className="mt-6 flex flex-wrap items-baseline gap-3">
            <p className="text-2xl text-porcelain">{formatPrice(product.price)}</p>
            {product.mrp && product.mrp > product.price ? (
              <>
                <p className="text-base text-porcelain/50 line-through">
                  {formatPrice(product.mrp)}
                </p>
                <p className="text-[0.7rem] uppercase tracking-luxury text-gold-light">
                  {Math.round(((product.mrp - product.price) / product.mrp) * 100)}% off
                </p>
              </>
            ) : null}
          </div>
          {product.offer ? (
            <p className="mt-3 inline-block rounded-full bg-[#8B0000] px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
              {product.offer.type === "bogo"
                ? "Buy 1 Get 1 Free · you get 2 of this piece"
                : product.offer.label}
            </p>
          ) : null}
          <p className="mt-2 text-xs text-mist">Inclusive of all taxes</p>
          <ColourOptions current={product} options={options} onSelect={choose} />

          <div className="mt-8">
            {/* Keyed by piece, so a size chosen for one colour is not carried to the next. */}
            <AddToCartButton key={product.id} product={product} />
          </div>
          {/* Available or sold out, and nothing more: the shop's count of what
              is on the shelf is not shown to clients. */}
          <p className="mt-6 text-sm text-porcelain/60">
            Availability:{" "}
            {!product.inStock || product.stockQuantity === 0 ? (
              <span className="text-porcelain/45">Sold out</span>
            ) : (
              <span className="text-gold-light">In stock</span>
            )}
          </p>
        </div>
      </section>
      <ProductInfoTabs
        key={product.id}
        description={product.description}
        details={product.details}
        material={product.material}
        netQuantity={product.netQuantity}
      />
    </>
  );
}
