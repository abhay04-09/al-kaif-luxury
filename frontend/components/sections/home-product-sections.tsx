import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/products/product-card";
import { ComboCard } from "@/components/sections/combo-offers-section";
import { pickSets } from "@/lib/home-collections";
import { gendersOf, type Gender } from "@/lib/gender";
import { GenderFigures } from "@/components/brand/gender-icon";
import type { ApiCategory } from "@/lib/api";
import type { Combo, Product } from "@/types/product";

type HomeProductSectionsProps = {
  allProducts: Product[];
  categories: ApiCategory[];
  combos: Combo[];
};

/** How many pieces a section shows before "View all": two full rows of three, or three of two. */
const PER_SECTION = 6;

/** The order the shop wants its categories read in; any other follows as the panel lists it. */
const HOME_ORDER = ["mangalsutra", "bangles", "chain", "earrings", "rings"];

const rankOf = (id: string) => {
  const rank = HOME_ORDER.indexOf(id);
  return rank === -1 ? HOME_ORDER.length : rank;
};

const gridClass = "grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 lg:gap-6";

function Section({
  title,
  href,
  genders,
  children
}: {
  title: string;
  /** Who the section's pieces are for, drawn as figures beside the title. */
  genders?: Gender[];
  /** Left out when everything is already on show. */
  href?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="min-w-0">
      {/* The name in the middle, the figures at the right end of the same row. */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <span aria-hidden="true" />
        <h2 className="text-center font-serif text-2xl font-bold uppercase tracking-wider text-brand-text sm:text-3xl">
          {title}
        </h2>
        <div className="flex justify-end">
          {genders ? <GenderFigures className="h-5 w-4 sm:h-6 sm:w-5" genders={genders} /> : null}
        </div>
      </div>
      <div className="mt-6 sm:mt-8">{children}</div>
      {href && (
        <div className="mt-8 flex justify-center">
          <Link
            aria-label={`View all ${title}`}
            href={href}
            className="group inline-flex items-center gap-2 border border-brand-text bg-brand-text px-8 py-3 text-xs font-bold uppercase tracking-luxury text-[#D4AF37] transition hover:bg-transparent hover:text-brand-text"
          >
            <span>View all</span>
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
        href: `/category/${child.id}`,
        products: available.filter(
          (product) => product.category === category.id && product.subcategory === child.id
        )
      }))
      .filter((section) => section.products.length > 0)
  );

  const sets = pickSets(allProducts);
  const byId = new Map(allProducts.map((product) => [product.id, product]));

  return (
    <section
      className="w-full scroll-mt-28 bg-brand-bg px-3 pb-10 pt-14 sm:px-6 sm:pb-16 sm:pt-20 lg:px-8"
      id="home-products"
    >
      <div className="mx-auto grid max-w-7xl gap-y-16">
        {sections.map((section) => (
          <Section
            key={section.key}
            title={section.title}
            genders={gendersOf(section.products)}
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
          <Section title="Combo Offers" href={combos.length > PER_SECTION ? "/combos" : undefined}>
            <div className={gridClass}>
              {combos.slice(0, PER_SECTION).map((combo) => (
                <ComboCard key={combo.id} combo={combo} byId={byId} />
              ))}
            </div>
          </Section>
        )}

        {/* Plain links to every category on the shop, for people and for search engines. */}
        {sections.length > 0 && (
          <nav aria-label="Popular searches" className="border-t border-brand-border pt-10 text-center">
            <h2 className="font-serif text-lg font-bold uppercase tracking-wider text-brand-text">
              Popular Searches
            </h2>
            <p className="mt-4 flex flex-wrap justify-center gap-x-2 gap-y-2 text-sm text-brand-muted">
              {sections.map((section, index) => (
                <span key={section.key}>
                  <Link className="underline underline-offset-2 hover:text-brand-gold" href={section.href}>
                    {section.title}
                  </Link>
                  {index < sections.length - 1 ? " |" : ""}
                </span>
              ))}
            </p>
          </nav>
        )}
      </div>
    </section>
  );
}
