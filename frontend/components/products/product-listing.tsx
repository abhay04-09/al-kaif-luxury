import Link from "next/link";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { SortSelect } from "@/components/products/sort-select";
import { ProductCard } from "@/components/products/product-card";
import { getStoreCategories, getStoreProducts, getPriceTiers } from "@/lib/product-service";
import {
  HOME_COLLECTION_TITLES,
  isHomeCollection,
  pickHomeCollection
} from "@/lib/home-collections";
import type { ProductCategory } from "@/types/product";
import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { GENDERS, genderOf, isGender, type Gender } from "@/lib/gender";

/** What a listing is asked to show; from the address of /products or /category/<id>. */
export type ListingParams = {
  category?: ProductCategory;
  subcategory?: string;
  search?: string;
  query?: string;
  tier?: string;
  collection?: string;
  sort?: string;
  availability?: string;
  page?: string;
  /** Who the pieces are for: women, men or kids (read from the name, see lib/gender). */
  for?: string;
};

/** "Jewellery for Men", or a heading narrowed to one gender. */
function forHeading(heading: string, gender: Gender | null): string {
  if (!gender) return heading;
  const label = GENDERS.find((item) => item.id === gender)!.label;
  return heading === "AL-KAIF Jewellery Collection" ? `Jewellery for ${label}` : `${heading} for ${label}`;
}

/**
 * The one address of a listing. A category (or one of its types) has its own
 * page, /category/<id>; searches and the home page's boxes stay on /products.
 */
export function listingHref(params: Record<string, string | undefined>): string {
  const { category, subcategory, ...rest } = params;
  const own = category && !rest.search && !rest.query && !rest.collection;
  const query = new URLSearchParams();
  const kept = own ? rest : params;
  for (const [key, value] of Object.entries(kept)) if (value) query.set(key, value);
  const text = query.toString();
  if (own) return `/category/${encodeURIComponent(subcategory || category)}${text ? `?${text}` : ""}`;
  return `/products${text ? `?${text}` : ""}`;
}

/** How many pieces a page of the grid holds. */
const PER_PAGE = 24;

const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "price-low", label: "Price: low to high" },
  { value: "price-high", label: "Price: high to low" },
  { value: "name", label: "Name: A to Z" }
];

/** The links that make up one box of the filter column. */
type FilterLink = { label: string; href: string; active: boolean; count?: number };

function FilterBox({ title, links }: { title: string; links: FilterLink[] }) {
  if (links.length < 2) return null;
  return (
    <div className="border-b border-brand-border py-5 first:pt-0 last:border-b-0">
      <h2 className="text-xs font-bold uppercase tracking-luxury text-brand-text">{title}</h2>
      <ul className="mt-3 space-y-2">
        {links.map((link) => (
          <li key={link.label}>
            <Link
              aria-current={link.active ? "true" : undefined}
              className={`flex items-center justify-between gap-3 text-sm transition hover:text-brand-gold ${
                link.active ? "font-bold text-brand-gold" : "text-brand-muted"
              }`}
              href={link.href}
            >
              <span>{link.label}</span>
              {link.count !== undefined ? <span className="text-xs">{link.count}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A title per category, and one canonical address per listing: sorting,
 * stock and price filters only reorder or narrow the same pieces, so they all
 * point back to the plain category page. Search results are not indexed.
 */
export async function listingMetadata(params: ListingParams): Promise<Metadata> {
  const { category, subcategory, search, query, collection, page } = params;
  const gender = isGender(params.for) ? params.for : null;
  const categories = await getStoreCategories();
  const group = category ? categories.find((item) => item.id === category) : undefined;
  const child = group && subcategory
    ? group.children?.find((item) => item.id === subcategory)
    : undefined;
  const homeCollection = isHomeCollection(collection) ? collection : null;
  const plainHeading =
    child?.name ?? group?.name ?? (homeCollection ? HOME_COLLECTION_TITLES[homeCollection] : null);
  const heading = gender
    ? forHeading(plainHeading && plainHeading !== "Fine Jewellery" ? plainHeading : "AL-KAIF Jewellery Collection", gender)
    : plainHeading;

  const own = child ?? group;
  const title = own?.seoTitle && !gender
    ? own.seoTitle
    : heading
    ? `${heading} | ${SITE_NAME} Artificial Jewellery`
    : `Shop All Jewellery | ${SITE_NAME}`;
  const description = own?.seoDescription && !gender
    ? own.seoDescription
    : heading
    ? `Shop ${heading.toLowerCase()} at ${SITE_NAME}. Browse handcrafted artificial jewellery online with delivery across India.`
    : `Shop every piece at ${SITE_NAME}: necklaces, earrings, bangles, rings and more handcrafted artificial jewellery, delivered across India.`;

  const pageNumber = Number(page);
  const canonical = listingHref({
    category: group?.id,
    subcategory: group && child ? child.id : undefined,
    collection: homeCollection ?? undefined,
    for: gender ?? undefined,
    page: Number.isInteger(pageNumber) && pageNumber > 1 ? String(pageNumber) : undefined
  });

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical },
    robots: search || query ? { index: false, follow: true } : undefined
  };
}

export async function ProductListing({ params }: { params: ListingParams }) {
  const { category, subcategory, search, query, tier, collection, sort, availability, page } = params;
  // "View all" on the home page: the pieces one of its boxes was drawn from.
  const homeCollection = isHomeCollection(collection) ? collection : null;
  const keyword = (search || query || "").toLowerCase().trim();
  const gender = isGender(params.for) ? params.for : null;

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
  const collected = homeCollection ? pickHomeCollection(homeCollection, visibleProducts) : visibleProducts;
  // How many of what is on show are for each gender, before narrowing to one.
  const genderCounts = { women: 0, men: 0, kids: 0 };
  for (const product of collected) genderCounts[genderOf(product.name)]++;
  const shownProducts = gender ? collected.filter((product) => genderOf(product.name) === gender) : collected;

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
  heading = forHeading(heading, gender);

  // ── Filters, order and pages ────────────────────────────────────────────
  // With a single category on the shop its types are always on offer, whether
  // or not the client arrived through one of them.
  const filterCategory = activeCategory ?? (stockedCategories.length === 1 ? stockedCategories[0] : undefined);
  const universe = wholeShop ?? allProducts;

  // A women's or men's page lists its pieces by name unless asked otherwise.
  const defaultSort = gender ? "name" : "newest";
  const sortKey = SORTS.some((option) => option.value === sort) ? (sort as string) : defaultSort;
  const inStockOnly = availability === "in";

  let listed = inStockOnly ? shownProducts.filter((product) => product.inStock) : shownProducts;
  if (sortKey === "price-low") listed = [...listed].sort((a, b) => a.price - b.price);
  else if (sortKey === "price-high") listed = [...listed].sort((a, b) => b.price - a.price);
  else if (sortKey === "name") listed = [...listed].sort((a, b) => a.name.localeCompare(b.name));

  const pageCount = Math.max(1, Math.ceil(listed.length / PER_PAGE));
  const pageNumber = Math.min(Math.max(1, Number.parseInt(page ?? "1", 10) || 1), pageCount);
  const pageItems = listed.slice((pageNumber - 1) * PER_PAGE, pageNumber * PER_PAGE);

  /** This page's address with some of its choices changed; the rest are kept. */
  const link = (patch: Record<string, string | undefined>) => {
    const next: Record<string, string | undefined> = {
      category,
      subcategory,
      tier,
      collection,
      search: search || query || undefined,
      sort: sortKey === defaultSort ? undefined : sortKey,
      availability: inStockOnly ? "in" : undefined,
      for: gender ?? undefined,
      ...patch
    };
    return listingHref(next);
  };

  const typeLinks: FilterLink[] = filterCategory
    ? [
        {
          label: "All",
          href: link({ category: filterCategory.id, subcategory: undefined }),
          active: !subcategory
        },
        ...(filterCategory.children ?? [])
          .map((sub) => ({
            label: sub.name,
            href: link({ category: filterCategory.id, subcategory: sub.id }),
            active: subcategory === sub.id,
            // On a women's or men's page, only that gender's pieces count.
            count: universe.filter(
              (product) =>
                product.category === filterCategory.id &&
                product.subcategory === sub.id &&
                (!gender || genderOf(product.name) === gender)
            ).length
          }))
          .filter((item) => item.count > 0 || item.active)
      ]
    : [];

  const classLinks: FilterLink[] =
    stockedTiers.length > 1
      ? [
          { label: "All", href: link({ tier: undefined }), active: !tier },
          ...stockedTiers.map((band) => ({
            label: band.name,
            href: link({ tier: band.id }),
            active: tier === band.id
          }))
        ]
      : [];

  const genderLinks: FilterLink[] = [
    { label: "All", href: link({ for: undefined, sort: undefined, page: undefined }), active: !gender },
    ...GENDERS.map((item) => ({
      label: item.label,
      href: link({ for: item.id, sort: undefined, page: undefined }),
      active: gender === item.id,
      count: genderCounts[item.id]
    })).filter((item) => item.count > 0 || item.active)
  ];

  const availabilityLinks: FilterLink[] = [
    { label: "All", href: link({ availability: undefined }), active: !inStockOnly },
    { label: "In stock", href: link({ availability: "in" }), active: inStockOnly }
  ];

  const filters = (
    <>
      {genderLinks.length > 2 ? <FilterBox links={genderLinks} title="Shop for" /> : null}
      <FilterBox links={typeLinks} title="Category" />
      <FilterBox links={classLinks} title="Price class" />
      <FilterBox links={availabilityLinks} title="Availability" />
    </>
  );

  // The strip of gold above the grid, when something here is on offer.
  const onOffer = listed.find((product) => product.offer)?.offer;
  const stripText = onOffer
    ? onOffer.label === "B1G1 FREE"
      ? `Buy 1 Get 1 FREE ${heading}`
      : `${onOffer.label} on ${heading}`
    : null;

  const sortHrefs = Object.fromEntries(
    SORTS.map((option) => [option.value, link({ sort: option.value === defaultSort ? undefined : option.value })])
  );

  return (
    <>
      <Navbar />

      {stripText ? (
        <div aria-label={stripText} className="overflow-hidden bg-brand-gold py-3 text-white" role="img">
          <div className="marquee-track flex w-max gap-16 pr-16 whitespace-nowrap font-serif text-lg font-bold sm:text-2xl">
            {Array.from({ length: 8 }).map((_, index) => (
              <span aria-hidden="true" key={index}>
                {stripText}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <main className="mx-auto min-h-screen max-w-7xl px-4 pb-20 pt-8 sm:px-8 sm:pt-12 lg:px-10">
        <div className="text-center">
          <h1 className="font-serif text-3xl font-bold leading-tight text-brand-text sm:text-4xl">{heading}</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-brand-muted">
            {(activeSubcategory ?? activeCategory)?.description && !keyword && !homeCollection
              ? (activeSubcategory ?? activeCategory)!.description
              : "Every piece is quality-checked, individually curated, and dispatched with AL-KAIF\u2019s signature tamper-proof packaging."}
          </p>
        </div>

        <div className="mt-8 flex items-center justify-between gap-4 border-y border-brand-border py-3">
          <p className="text-sm text-brand-muted">
            {listed.length} {listed.length === 1 ? "product" : "products"}
          </p>
          <SortSelect hrefs={sortHrefs} options={SORTS} value={sortKey} />
        </div>

        <div className="mt-6 grid gap-8 lg:grid-cols-[220px_1fr] lg:gap-10">
          {/* On a phone the filters fold into one tap; on a desktop they stand beside the grid. */}
          <details className="border border-brand-border bg-brand-surface px-4 lg:hidden">
            <summary className="cursor-pointer py-3 text-xs font-bold uppercase tracking-luxury text-brand-text">
              Filters
            </summary>
            <div className="pb-2">{filters}</div>
          </details>
          <aside className="hidden lg:block">{filters}</aside>

          <div className="min-w-0">
            {listed.length === 0 ? (
              <div className="mx-auto mt-6 max-w-xl border border-brand-border bg-brand-surface px-8 py-14 text-center">
                <p className="text-[0.7rem] uppercase tracking-luxury text-brand-gold">The Atelier</p>
                <h2 className="mt-4 font-serif text-3xl text-brand-text">Creations Coming Soon</h2>
                <p className="mt-4 text-sm leading-7 text-brand-muted">
                  Nothing here matches yet. Try clearing a filter, or check back shortly — each piece is
                  quality-checked and curated by hand before it appears.
                </p>
                <Link
                  className="mt-8 inline-block border border-brand-gold px-6 py-3 text-xs uppercase tracking-luxury text-brand-gold hover:bg-brand-gold hover:text-black"
                  href="/products"
                >
                  See everything
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-10">
                {pageItems.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}

            {pageCount > 1 && (
              <nav aria-label="Pages" className="mt-12 flex flex-wrap items-center justify-center gap-2 text-sm">
                {pageNumber > 1 && (
                  <Link
                    className="border border-brand-border px-4 py-2 hover:border-brand-gold hover:text-brand-gold"
                    href={link({ page: String(pageNumber - 1) })}
                  >
                    Previous
                  </Link>
                )}
                {Array.from({ length: pageCount }, (_, index) => index + 1)
                  .filter((n) => n === 1 || n === pageCount || Math.abs(n - pageNumber) <= 1)
                  .map((n, index, shown) => (
                    <span className="flex items-center gap-2" key={n}>
                      {index > 0 && n - shown[index - 1] > 1 ? <span className="text-brand-muted">…</span> : null}
                      <Link
                        aria-current={n === pageNumber ? "page" : undefined}
                        className={`min-w-10 border px-3 py-2 text-center ${
                          n === pageNumber
                            ? "border-brand-text bg-brand-text text-[#D4AF37]"
                            : "border-brand-border hover:border-brand-gold hover:text-brand-gold"
                        }`}
                        href={link({ page: n === 1 ? undefined : String(n) })}
                      >
                        {n}
                      </Link>
                    </span>
                  ))}
                {pageNumber < pageCount && (
                  <Link
                    className="border border-brand-border px-4 py-2 hover:border-brand-gold hover:text-brand-gold"
                    href={link({ page: String(pageNumber + 1) })}
                  >
                    Next
                  </Link>
                )}
              </nav>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}
