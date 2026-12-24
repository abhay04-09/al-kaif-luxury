"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSession } from "@/components/auth/session-provider";

// Where the shop's admin panel lives, for the editor-only link below.
const ADMIN_URL = (
  process.env.NEXT_PUBLIC_ADMIN_URL ?? "https://al-kaiff-admin.pages.dev"
).replace(/\/$/, "");
import { AddToCartButton } from "@/components/products/add-to-cart-button";
import { ColourOptions } from "@/components/products/colour-options";
import { ProductGallery } from "@/components/products/product-gallery";
import { ProductInfoTabs } from "@/components/products/product-info-tabs";
import { PRODUCT_BENEFITS } from "@/lib/product-benefits";
import { StickyBuyBar } from "@/components/products/sticky-buy-bar";
import { WhyChooseUs } from "@/components/products/why-choose-us";
import { ShareButton } from "@/components/products/share-button";
import { formatPrice } from "@/lib/products";
import type { Product } from "@/types/product";

/** Pictures added to the end of every product's gallery; files in public/products-common. */
const COMMON_IMAGES = ["/products-common/al-kaif-promise.webp", "/products-common/al-kaif-trust-portrait.webp"];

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
  initialId
}: {
  /** Every colour of this design, the one being viewed included. One entry when there are no other colours. */
  options: Product[];
  initialId: string;
}) {
  // Shown to the shop's own admin account only, worked out in the browser so
  // the page itself stays the same cached copy for everyone. It opens the admin
  // panel, which asks for its own sign-in and does the editing and the checks.
  const { user } = useSession();
  const adminUrl = user?.role === "admin" ? ADMIN_URL : null;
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
  // Every product ends with the same two pictures: the AL-KAIF promise and
  // the brand banner, shown after the piece's own photographs.
  const productImages = [...new Set([product.image, ...product.gallery, ...COMMON_IMAGES].filter(Boolean))];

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
          <h1 className="mt-3 font-serif text-2xl font-bold leading-snug text-brand-text sm:mt-4 sm:text-3xl">
            {product.name}
          </h1>
          {/* The MRP is only shown when the shop has set one that is genuinely
              higher; otherwise the price stands on its own. */}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <p className="text-2xl font-bold text-brand-ruby">{formatPrice(product.price)}</p>
            {product.mrp && product.mrp > product.price ? (
              <>
                <p className="text-base text-brand-muted line-through">
                  {formatPrice(product.mrp)}
                </p>
                <p className="bg-[#8B0000] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                  SAVE {Math.round(((product.mrp - product.price) / product.mrp) * 100)}%
                </p>
              </>
            ) : null}
          </div>
          <p className="mt-2 text-xs text-brand-muted">Inclusive of all taxes</p>
          {product.offer ? (
            <p className="mt-4 border border-dashed border-[#8B0000] bg-[#8B0000]/5 px-4 py-3 text-sm font-bold text-[#8B0000]">
              {product.offer.type === "bogo"
                ? "Buy 1 Get 1 Free — you get 2 of this piece"
                : product.offer.label}
            </p>
          ) : null}

          {/* Why shop here. The first two repeat the shop's own copy; the rest
              are TODO placeholders, see lib/product-benefits.ts */}
          <ul
            className={`mt-5 grid gap-2 ${PRODUCT_BENEFITS.length >= 3 ? "grid-cols-3" : "grid-cols-2"} ${
              PRODUCT_BENEFITS.length === 0 ? "hidden" : ""
            }`}
          >
            {PRODUCT_BENEFITS.map((benefit) => (
              <li
                className="flex flex-col items-center gap-1.5 border border-brand-border bg-brand-surface px-2 py-3 text-center text-[11px] font-medium leading-tight text-brand-text"
                key={benefit}
              >
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand-gold" />
                {benefit}
              </li>
            ))}
          </ul>
          <ColourOptions current={product} options={options} onSelect={choose} />

          <div className="mt-8" id="buy-buttons">
            {/* Keyed by piece, so a size chosen for one colour is not carried to the next. */}
            <AddToCartButton key={product.id} product={product} />
          </div>
          {/* Available or sold out, and nothing more: the shop's count of what
              is on the shelf is not shown to clients. */}
          <p className="mt-6 text-sm text-brand-muted">
            Availability:{" "}
            {!product.inStock || product.stockQuantity === 0 ? (
              <span className="text-brand-muted">Sold out</span>
            ) : (
              <span className="text-gold-light">In stock</span>
            )}
          </p>

          {/* The shop's reviews page, on every piece. Drawn at 1092 x 291
              (3.75 : 1) and stored at twice that, so it stays sharp on phones;
              it spans the column on any screen, and keeps its shape. */}
          <Link
            aria-label="Customer reviews — real people, real experiences. Read them"
            className="mt-6 block overflow-hidden rounded-sm border border-brand-border shadow-sm transition duration-200 hover:border-brand-gold hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
            href="/reviews"
          >
            <Image
              alt="AL-KAIF customer reviews — real people, real experiences"
              className="h-auto w-full"
              height={582}
              sizes="(min-width: 1024px) 560px, 100vw"
              src="/banners/customer-reviews-wide.webp"
              width={2184}
            />
          </Link>
        </div>
      </section>
      <StickyBuyBar product={product} watchId="buy-buttons" />
      <WhyChooseUs />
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
