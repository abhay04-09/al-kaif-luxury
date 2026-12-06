"use client";

import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/products";
import type { CartItem, Product } from "@/types/product";

const cartStorageKey = "al-kaif-cart";

/**
 * A slim bar that holds the piece's name, price and an add button at the foot of
 * the screen once the main buttons have scrolled out of sight. A piece that needs
 * a size takes the client back up to choose it; the rest go straight into the bag.
 */
export function StickyBuyBar({
  product,
  watchId
}: {
  product: Product;
  /** The id of the element holding the main buttons; the bar shows when it is off screen. */
  watchId: string;
}) {
  const [visible, setVisible] = useState(false);
  const [added, setAdded] = useState(false);
  const needsSize = (product.sizes ?? []).length > 1;

  useEffect(() => {
    const target = document.getElementById(watchId);
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        // Only once the buttons have gone off the top, not while they are still below.
        setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [watchId]);

  if (!product.inStock) return null;

  function add() {
    if (needsSize) {
      document.getElementById(watchId)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const size = (product.sizes ?? [])[0] ?? null;
    const existing = window.localStorage.getItem(cartStorageKey);
    const cart: CartItem[] = existing ? JSON.parse(existing) : [];
    const line = cart.find(
      (item) => item.productId === product.id && (item.size ?? null) === size
    );
    if (line) {
      line.quantity += 1;
    } else {
      cart.push({ productId: product.id, quantity: 1, ...(size ? { size } : {}) });
    }
    window.localStorage.setItem(cartStorageKey, JSON.stringify(cart));
    window.dispatchEvent(new Event("al-kaif-cart-updated"));
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2000);
  }

  return (
    <div
      aria-hidden={!visible}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-brand-border bg-brand-surface/95 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur transition-transform duration-200 ${
        visible ? "translate-y-0" : "translate-y-full"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-8 lg:px-10">
        <div className="min-w-0">
          <p className="truncate font-serif text-sm font-bold text-brand-text sm:text-base">
            {product.name}
          </p>
          <p className="text-sm font-bold text-brand-ruby">{formatPrice(product.price)}</p>
        </div>
        <button
          className="shrink-0 bg-brand-text px-6 py-3 text-[11px] font-bold uppercase tracking-luxury text-[#D4AF37] transition hover:opacity-90 sm:px-10"
          onClick={add}
          tabIndex={visible ? 0 : -1}
          type="button"
        >
          {added ? "Added to bag" : needsSize ? "Choose size" : "Add to bag"}
        </button>
      </div>
    </div>
  );
}
