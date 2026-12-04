import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/products/product-card";
import { ComboCard } from "@/components/sections/combo-offers-section";
import { pickSets } from "@/lib/home-collections";
import type { ApiCategory } from "@/lib/api";
import type { Combo, Product } from "@/types/product";

type HomeProductSectionsProps = {
  allProducts: Product[];
  categories: ApiCategory[];
  combos: Combo[];
};

/** How many pieces a section shows before "View more". */
const PER_SECTION = 10;

/** The order the shop wants its categories read in; any other follows as the panel lists it. */
const HOME_ORDER = ["mangalsutra", "bangles", "chain", "earrings", "rings"];

const rankOf = (id: string) => {
  const rank = HOME_ORDER.indexOf(id);
  return rank === -1 ? HOME_ORDER.length : rank;
};

const gridClass = "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5 lg:gap-5";

function Section({
  title,
  href,
  children
}: {
  title: string;
  /** Left out when everything is already on show. */
  href?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="min-w-0">
      <h2 className="border-b border-brand-border pb-3 font-serif text-xl font-bold uppercase tracking-wider text-brand-text sm:text-2xl">
        {title}
      </h2>
      <div className="mt-5">{children}</div>
      {href && (
        <div className="mt-6 flex justify-center">
          <Link
            aria-label={`View more ${title}`}
            href={href}
            className="group inline-flex items-center gap-2 border border-brand-gold px-6 py-3 text-xs font-bold uppercase tracking-luxury text-brand-gold transition hover:bg-brand-gold hover:text-black"
          >
            <span>View more</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      )}
    </section>
  );
}

function Pieces({ products }: { products: Product[] }) {
  return (
    <div className={gridClass}>
      {products.slice(0, PER_SECTION).map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

/**
 * The home page's product sections: one for each category that holds a piece,
 * then Combo Sets and Combo Offers. The catalogue arrives newest first, so a
 * piece just added in the admin panel takes the first place in its section.
 */
export function HomeProductSections({ allProducts, categories, combos }: HomeProductSectionsProps) {
  const available = allProducts.filter((product) => product.inStock);

  const sections = categories.flatMap((category) =>
    [...(category.children ?? [])]
      .sort((a, b) => rankOf(a.id) - rankOf(b.id))
      .map((child) => ({
        key: `${category.id}/${child.id}`,
        title: child.name,
        href: `/products?category=${category.id}&subcategory=${child.id}`,
        products: available.filter(
          (product) => product.category === category.id && product.subcategory === child.id
        )
      }))
      .filter((section) => section.products.length > 0)
  );

  const sets = pickSets(allProducts);
  const byId = new Map(allProducts.map((product) => [product.id, product]));

  return (
    <section className="w-full border-t border-brand-border bg-brand-bg px-3 py-10 sm:px-6 sm:py-16 lg:px-8">
      <div className="mx-auto grid max-w-7xl gap-y-14">
        {sections.map((section) => (
          <Section
            key={section.key}
            title={section.title}
            href={section.products.length > PER_SECTION ? section.href : undefined}
          >
            <Pieces products={section.products} />
          </Section>
        ))}
        {sets.length > 0 && (
          <Section
            title="Combo Sets"
            href={sets.length > PER_SECTION ? "/products?collection=sets" : undefined}
          >
            <Pieces products={sets} />
          </Section>
        )}
        {combos.length > 0 && (
          <Section title="Combo Offers" href="/combos">
            <div className={gridClass}>
              {combos.slice(0, PER_SECTION).map((combo) => (
                <ComboCard key={combo.id} combo={combo} byId={byId} />
              ))}
            </div>
          </Section>
        )}
      </div>
    </section>
  );
}
