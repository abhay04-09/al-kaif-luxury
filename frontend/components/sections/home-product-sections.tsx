import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/products/product-card";
import { ComboCard } from "@/components/sections/combo-offers-section";
import { ScrollBox } from "@/components/sections/scroll-box";
import { pickBestSellers, pickNewArrivals, pickTraditional } from "@/lib/home-collections";
import type { Combo, Product } from "@/types/product";

type HomeProductSectionsProps = {
  allProducts: Product[];
  combos: Combo[];
};

/** How many pieces each box holds; the first two rows show, the rest are scrolled to. */
const PER_BOX = 24;

function Box({
  title,
  href,
  children
}: {
  title: string;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="min-w-0">
      <div className="flex items-end justify-between gap-4 border-b border-brand-border pb-3">
        <h2 className="font-serif text-xl font-bold uppercase tracking-wider text-brand-text sm:text-2xl">
          {title}
        </h2>
        <Link
          href={href}
          className="group flex shrink-0 items-center gap-1.5 text-[0.7rem] font-bold uppercase tracking-luxury text-brand-gold transition hover:text-brand-text"
        >
          <span>View all</span>
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </Link>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/**
 * The home page's product boxes: New Arrivals, Best Sellers, Traditional
 * Collections and Combo Offers. Each shows two rows of cards (two across on a phone, four on a desktop) and scrolls
 * up and down inside itself for the rest. The boxes stack one under another.
 */
export function HomeProductSections({ allProducts, combos }: HomeProductSectionsProps) {
  // Until anything is ticked as new, the newest pieces stand in, so the box is
  // never left empty on a home page.
  const newArrivals = pickNewArrivals(allProducts, PER_BOX).slice(0, PER_BOX);
  const shownIds = new Set(newArrivals.slice(0, 8).map((product) => product.id));

  const bestSellers = pickBestSellers(allProducts)
    .filter((product) => !shownIds.has(product.id))
    .slice(0, PER_BOX);

  const traditional = pickTraditional(allProducts).slice(0, PER_BOX);

  const byId = new Map(allProducts.map((product) => [product.id, product]));

  return (
    <section className="w-full border-t border-brand-border bg-brand-bg px-3 py-10 sm:px-6 sm:py-16 lg:px-8">
      <div className="mx-auto grid max-w-7xl gap-y-14">
        {newArrivals.length > 0 && (
          <Box title="New Arrivals" href="/products?collection=new">
            <ScrollBox>
              {newArrivals.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </ScrollBox>
          </Box>
        )}
        {bestSellers.length > 0 && (
          <Box title="Best Sellers" href="/products?collection=best">
            <ScrollBox>
              {bestSellers.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </ScrollBox>
          </Box>
        )}
        {traditional.length > 0 && (
          <Box title="Traditional Collections" href="/products?collection=traditional">
            <ScrollBox>
              {traditional.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </ScrollBox>
          </Box>
        )}
        {combos.length > 0 && (
          <Box title="Combo Offers" href="/combos">
            <ScrollBox>
              {combos.map((combo) => (
                <ComboCard key={combo.id} combo={combo} byId={byId} />
              ))}
            </ScrollBox>
          </Box>
        )}
      </div>
    </section>
  );
}
