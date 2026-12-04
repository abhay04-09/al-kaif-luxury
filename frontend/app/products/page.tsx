import { Navbar } from "@/components/layout/navbar";
import { ProductCard } from "@/components/products/product-card";
import { getStoreCategories, getStoreProducts, getPriceTiers } from "@/lib/product-service";
import {
  HOME_COLLECTION_TITLES,
  isHomeCollection,
  pickHomeCollection
} from "@/lib/home-collections";
import type { ProductCategory } from "@/types/product";

type ProductsPageProps = {
  searchParams: Promise<{
    category?: ProductCategory;
    subcategory?: string;
    search?: string;
    query?: string;
    tier?: string;
    collection?: string;
  }>;
};

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const { category, subcategory, search, query, tier, collection } = await searchParams;
  // "View all" on the home page: the pieces one of its boxes was drawn from.
  const homeCollection = isHomeCollection(collection) ? collection : null;
  const keyword = (search || query || "").toLowerCase().trim();

  const isFiltered = Boolean(category || subcategory || tier);
  const [allProducts, categories, tiers, wholeShop] = await Promise.all([
    getStoreProducts(category, subcategory, tier),
    getStoreCategories(),
    getPriceTiers(),
    // Only needed to see which categories hold anything; an unfiltered page
    // already has the whole shop in hand.
    isFiltered ? getStoreProducts() : Promise.resolve(null)
  ]);

  // A category with nothing in it is left out rather than offered, the same as
  // an empty price band below: a "Bespoke Perfumes" button that opens an empty
  // page reads as a broken shop. It returns by itself once a piece is added,
  // and the category being viewed is always kept.
  const stockedCategories = categories.filter(
    (item) =>
      item.id === category || (wholeShop ?? allProducts).some((p) => p.category === item.id)
  );

  const visibleProducts = keyword
    ? allProducts.filter((p) => {
        const name = p.name.toLowerCase();
        const desc = (p.description || "").toLowerCase();
        const details = (p.details || []).join(" ").toLowerCase();
        const cat = (p.category || "").toLowerCase();

        // "ring" is also inside "earring", so a plain substring match listed
        // 436 earrings, mangalsutras and chains as rings. A ring is a piece
        // filed under Rings, or one that names itself a ring as a whole word.
        if (keyword === "ring") return p.subcategory === "rings" || /\brings?\b/.test(name);
        if (keyword === "bangle") return name.includes("bangle") || name.includes("kada") || name.includes("bracelet") || desc.includes("bangle");
        if (keyword === "jhumka" || keyword === "earring" || keyword === "earrings") return name.includes("jhumka") || name.includes("earring") || name.includes("chandbali") || desc.includes("earring");
        if (keyword === "necklace") return name.includes("necklace") || name.includes("set") || name.includes("choker") || desc.includes("necklace");
        if (keyword === "chain") return name.includes("chain") || name.includes("locket") || desc.includes("chain");
        if (keyword === "mangalsutra") return name.includes("mangal") || name.includes("sutra") || desc.includes("mangalsutra");

        return name.includes(keyword) || desc.includes(keyword) || details.includes(keyword) || cat.includes(keyword);
      })
    : allProducts;
  const shownProducts = homeCollection ? pickHomeCollection(homeCollection, visibleProducts) : visibleProducts;

  // A band with nothing in it is left out rather than offered: a "Premium"
  // button that always opens an empty page reads as a broken shop. When the
  // bag is filtered by band, the whole category is fetched to count against.
  const catalogue = tier ? await getStoreProducts(category, subcategory) : allProducts;
  const stockedTiers = tiers.filter((band) => {
    if (band.minINR === undefined) return true;
    return catalogue.some(
      (p) =>
        (p.basePrice ?? p.price) >= (band.minINR ?? 0) &&
        (band.maxINR === null || band.maxINR === undefined || (p.basePrice ?? p.price) <= band.maxINR)
    );
  });

  const activeCategory = categories.find((item) => item.id === category);
  const subcategories = activeCategory?.children ?? [];
  const activeSubcategory = subcategories.find((sub) => sub.id === subcategory);

  let heading = "AL-KAIF Jewellery Collection";
  if (keyword === "ring") heading = "Royal Heritage Rings";
  else if (keyword === "bangle") heading = "Classic Bangles & Bracelets";
  else if (keyword === "jhumka" || keyword === "earring" || keyword === "earrings") heading = "Jhumkas & Drop Earrings";
  else if (keyword === "necklace") heading = "Necklace & Choker Sets";
  else if (keyword === "chain") heading = "Chains & Chain Jewellery";
  else if (keyword === "mangalsutra") heading = "Mangalsutras & Heritage Long Sets";
  else if (activeSubcategory) heading = activeSubcategory.name;
  else if (homeCollection) heading = HOME_COLLECTION_TITLES[homeCollection];
  else if (activeCategory?.name) heading = activeCategory.name === "Fine Jewellery" ? "AL-KAIF Jewellery Collection" : activeCategory.name;

  return (
    <>
      <Navbar />
      <main className="mx-auto min-h-screen max-w-7xl px-5 pb-24 pt-8 sm:px-8 sm:pt-16 lg:px-10">
        <p className="text-[0.7rem] uppercase tracking-luxury text-gold-light">AL-KAIF Shop</p>
        <div className="mt-3 flex flex-col gap-4 md:mt-4 md:flex-row md:items-end md:justify-between md:gap-6">
          <div>
            <h1 className="font-serif text-3xl leading-tight text-porcelain sm:text-5xl lg:text-6xl">{heading}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-porcelain/70 sm:mt-5 sm:text-base sm:leading-8">
              Every piece is quality-checked, individually curated, and dispatched with AL-KAIF's signature tamper-proof packaging.
            </p>
          </div>
          {stockedCategories.length > 0 && (
            <div className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0 sm:gap-3">
              <a
                className={`shrink-0 whitespace-nowrap border px-4 py-2.5 text-xs uppercase tracking-luxury text-porcelain hover:border-gold-light sm:py-3 ${
                  category ? "border-white/10" : "border-gold-light"
                }`}
                href="/products"
              >
                All
              </a>
              {stockedCategories.map((item) => (
                <a
                  key={item.id}
                  className={`shrink-0 whitespace-nowrap border px-4 py-2.5 text-xs uppercase tracking-luxury text-porcelain hover:border-gold-light sm:py-3 ${
                    category === item.id ? "border-gold-light" : "border-white/10"
                  }`}
                  href={`/products?category=${item.id}`}
                >
                  {item.name === "Fine Jewellery" ? "Artificial Jewellery" : item.name}
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Tier filter buttons without "Shop by price" label or price amounts */}
        {stockedTiers.length > 1 && (
          <div className="mt-5 items-center sm:mt-8 -mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0 sm:gap-3">
            <a
              className={`inline-flex shrink-0 whitespace-nowrap items-center justify-center rounded-full border px-5 py-2 text-xs uppercase tracking-luxury font-medium transition-all duration-200 ${
                tier
                  ? "border-brand-border bg-brand-bg/60 text-brand-text/80 hover:border-brand-gold hover:text-brand-gold hover:bg-brand-gold/10 hover:shadow-md hover:-translate-y-0.5"
                  : "border-brand-gold bg-brand-gold/15 text-brand-gold font-semibold shadow-md shadow-brand-gold/10 ring-1 ring-brand-gold/40"
              }`}
              href={`/products${category ? `?category=${category}` : ""}`}
            >
              All
            </a>
            {stockedTiers.map((band) => (
              <a
                key={band.id}
                className={`inline-flex shrink-0 whitespace-nowrap items-center justify-center rounded-full border px-5 py-2 text-xs uppercase tracking-luxury font-medium transition-all duration-200 ${
                  tier === band.id
                    ? "border-brand-gold bg-brand-gold/15 text-brand-gold font-semibold shadow-md shadow-brand-gold/10 ring-1 ring-brand-gold/40"
                    : "border-brand-border bg-brand-bg/60 text-brand-text/80 hover:border-brand-gold hover:text-brand-gold hover:bg-brand-gold/10 hover:shadow-md hover:-translate-y-0.5"
                }`}
                href={`/products?tier=${band.id}${category ? `&category=${category}` : ""}`}
              >
                {band.name}
              </a>
            ))}
          </div>
        )}

        {subcategories.length > 0 && (
          <div className="mt-5 items-center sm:mt-8 -mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0 sm:gap-3">
            <span className="shrink-0 self-center whitespace-nowrap text-[0.65rem] uppercase tracking-luxury text-porcelain/50">Refine</span>
            <a
              className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-[0.65rem] uppercase tracking-luxury hover:border-gold-light hover:text-porcelain ${
                subcategory ? "border-white/10 text-porcelain/80" : "border-gold-light text-porcelain"
              }`}
              href={`/products?category=${category}`}
            >
              All
            </a>
            {subcategories.map((sub) => (
              <a
                key={sub.id}
                aria-current={subcategory === sub.id ? "true" : undefined}
                className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-[0.65rem] uppercase tracking-luxury hover:border-gold-light hover:text-porcelain ${
                  subcategory === sub.id ? "border-gold-light text-porcelain" : "border-white/10 text-porcelain/80"
                }`}
                href={`/products?category=${category}&subcategory=${sub.id}`}
              >
                {sub.name}
              </a>
            ))}
          </div>
        )}

        {shownProducts.length === 0 ? (
          <div className="mx-auto mt-20 max-w-xl border border-gold-light/30 bg-white/[0.02] px-10 py-16 text-center">
            <p className="text-[0.7rem] uppercase tracking-luxury text-gold-light">The Atelier</p>
            <h2 className="mt-4 font-serif text-4xl text-porcelain">Creations Coming Soon</h2>
            <p className="mt-5 text-sm leading-7 text-porcelain/70">
              Our artisans are placing the final touches on this collection. Each piece is quality-checked
              and curated by hand before it appears here — please check back shortly.
            </p>
            <a
              className="mt-8 inline-block border border-gold-light px-6 py-3 text-xs uppercase tracking-luxury text-gold-light hover:bg-gold-light hover:text-ink"
              href="/"
            >
              Return Home
            </a>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:mt-12 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {shownProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
