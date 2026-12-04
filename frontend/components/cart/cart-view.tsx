"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getCartSummary } from "@/lib/cart";
import { useCatalogue } from "@/lib/use-catalogue";
import { formatPrice } from "@/lib/products";
import type { CartItem } from "@/types/product";

const cartStorageKey = "al-kaif-cart";

export function CartView() {
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    const stored = window.localStorage.getItem(cartStorageKey);
    setItems(stored ? JSON.parse(stored) : []);
  }, []);

  const { catalogue, combos } = useCatalogue();
  const summary = useMemo(
    () => getCartSummary(items, catalogue, combos),
    [items, catalogue, combos]
  );

  const persist = (nextItems: CartItem[]) => {
    setItems(nextItems);
    window.localStorage.setItem(cartStorageKey, JSON.stringify(nextItems));
    window.dispatchEvent(new Event("al-kaif-cart-updated"));
  };

  // A piece taken in two sizes is two separate lines, so the size has to match
  // as well as the id before a line is changed.
  const isSameLine = (item: CartItem, productId: string, size?: string) =>
    item.productId === productId && (item.size ?? null) === (size ?? null);

  const updateQuantity = (
    productId: string,
    size: string | undefined,
    direction: "increase" | "decrease"
  ) => {
    const nextItems = items
      .map((item) =>
        isSameLine(item, productId, size)
          ? {
              ...item,
              quantity:
                direction === "increase"
                  ? item.quantity + 1
                  : Math.max(0, item.quantity - 1)
            }
          : item
      )
      .filter((item) => item.quantity > 0);

    persist(nextItems);
  };

  const removeItem = (productId: string, size?: string) => {
    persist(items.filter((item) => !isSameLine(item, productId, size)));
  };

  if (summary.lines.length === 0) {
    return (
      <section className="mx-auto min-h-screen max-w-4xl px-5 pb-24 pt-36 sm:px-8 lg:px-10">
        <p className="text-[0.7rem] uppercase tracking-luxury text-gold-light">Shopping Bag</p>
        <h1 className="mt-4 font-serif text-5xl text-porcelain">Your bag is empty.</h1>
        <p className="mt-5 text-porcelain/70">Explore the collection and add your first piece.</p>
        <Link
          className="mt-8 inline-flex min-h-12 items-center border border-gold/70 px-6 py-3 text-[0.72rem] uppercase tracking-luxury text-porcelain transition hover:bg-gold hover:text-obsidian"
          href="/products"
        >
          Shop Collection
        </Link>
      </section>
    );
  }

  return (
    <section className="mx-auto min-h-screen max-w-7xl px-5 pb-24 pt-36 sm:px-8 lg:px-10">
      <div className="grid gap-10 lg:grid-cols-[1fr_24rem]">
        <div>
          <p className="text-[0.7rem] uppercase tracking-luxury text-gold-light">Shopping Bag</p>
          <h1 className="mt-4 font-serif text-5xl text-porcelain">Selected Pieces</h1>
          <div className="mt-10 divide-y divide-white/10 border-y border-white/10">
            {summary.lines.map(({ product, quantity, size, lineTotal, href, bundle, worth }) => (
              <div
                className="grid gap-5 py-6 sm:grid-cols-[6rem_1fr_auto] sm:items-start"
                key={`${product.id}-${size ?? ""}`}
              >
                <Link
                  className="relative block aspect-[4/5] w-24 shrink-0 overflow-hidden border border-white/10 bg-onyx"
                  href={href}
                >
                  <Image
                    alt={product.name}
                    className="object-cover"
                    fill
                    sizes="96px"
                    src={product.image}
                  />
                </Link>
                <div>
                  <p className="text-xs uppercase tracking-luxury text-gold-light">
                    {product.collection}
                  </p>
                  <h2 className="mt-2 font-serif text-2xl text-porcelain">{product.name}</h2>
                  {!product.inStock && (
                    <p className="mt-2 text-xs uppercase tracking-luxury text-red-400">
                      Sold out — remove to continue
                    </p>
                  )}
                  {bundle ? (
                    <ul className="mt-2 space-y-0.5 text-sm text-porcelain/60">
                      {bundle.map((piece, index) => (
                        <li key={index}>
                          {piece.name}
                          {piece.size ? ` · ${piece.size}` : ""}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-porcelain/60">{product.material}</p>
                  )}
                  {product.offer ? (
                    <p className="mt-2 text-xs font-bold uppercase tracking-luxury text-gold-light">
                      {product.offer.type === "bogo"
                        ? `Buy 1 Get 1 · +${quantity} free of this piece`
                        : product.offer.label}
                    </p>
                  ) : null}
                  {size && (
                    <p className="mt-2 text-xs uppercase tracking-luxury text-porcelain/70">
                      Size: <span className="text-gold-light">{size}</span>
                    </p>
                  )}
                  {worth !== undefined ? (
                    <div className="mt-4 text-sm">
                      <span className="text-porcelain/50 line-through">{formatPrice(worth)}</span>{" "}
                      <span className="text-porcelain">{formatPrice(lineTotal)}</span>
                      <p className="mt-1 text-xs text-gold-light">
                        Combo price · you save {formatPrice(worth - lineTotal)}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-4 text-sm text-porcelain/80">{formatPrice(lineTotal)}</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    aria-label={`Decrease ${product.name} quantity`}
                    className="grid h-10 w-10 place-items-center border border-white/10 text-porcelain transition hover:border-gold-light hover:text-gold-light"
                    onClick={() => updateQuantity(product.id, size, "decrease")}
                    type="button"
                  >
                    <Minus aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <span className="w-8 text-center text-sm text-porcelain">{quantity}</span>
                  <button
                    aria-label={`Increase ${product.name} quantity`}
                    className="grid h-10 w-10 place-items-center border border-white/10 text-porcelain transition hover:border-gold-light hover:text-gold-light"
                    onClick={() => updateQuantity(product.id, size, "increase")}
                    type="button"
                  >
                    <Plus aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <button
                    aria-label={`Remove ${product.name}`}
                    className="grid h-10 w-10 place-items-center border border-white/10 text-porcelain transition hover:border-gold-light hover:text-gold-light"
                    onClick={() => removeItem(product.id, size)}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
        <aside className="h-fit border border-white/10 bg-onyx p-6">
          <h2 className="font-serif text-3xl text-porcelain">Order Summary</h2>
          <div className="mt-6 space-y-4 text-sm text-porcelain/72">
            {summary.comboSavings > 0 ? (
              <>
                <div className="flex justify-between">
                  <span>Price without combos</span>
                  <span className="line-through">
                    {formatPrice(summary.subtotal + summary.comboSavings)}
                  </span>
                </div>
                <div className="flex justify-between text-gold-light">
                  <span>Combo savings</span>
                  <span>− {formatPrice(summary.comboSavings)}</span>
                </div>
              </>
            ) : null}
            <div className="flex justify-between">
              <span>{summary.comboSavings > 0 ? "Your price" : "Subtotal"}</span>
              <span>{formatPrice(summary.subtotal)}</span>
            </div>
            {/* Delivery is priced by the courier against a pin code, which the
                bag does not have. Calling it complimentary here and charging
                for it at checkout is how a client decides they were misled. */}
            <div className="flex justify-between">
              <span>Shipping</span>
              <span className="text-xs text-mist">Calculated at checkout</span>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-4 text-base text-porcelain">
              <span>
                Total
                <span className="mt-1 block text-xs text-mist">
                  GST included &middot; delivery added at checkout
                </span>
              </span>
              <span>{formatPrice(summary.total)}</span>
            </div>
          </div>
          {summary.hasSoldOut ? (
            <span className="mt-8 flex min-h-12 cursor-not-allowed items-center justify-center border border-white/15 px-6 py-3 text-center text-[0.72rem] uppercase tracking-luxury text-porcelain/45">
              Remove sold out pieces
            </span>
          ) : (
            <Link
              className="mt-8 flex min-h-12 items-center justify-center bg-gold px-6 py-3 text-[0.72rem] uppercase tracking-luxury text-obsidian transition hover:bg-gold-light"
              href="/checkout"
            >
              Continue to Checkout
            </Link>
          )}
        </aside>
      </div>
    </section>
  );
}
