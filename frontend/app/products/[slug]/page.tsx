import { notFound } from "next/navigation";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { ProductColourSwitch } from "@/components/products/product-colour-switch";
import { ProductRail } from "@/components/products/product-rail";
import { ScrollToTopOnOpen } from "@/components/products/scroll-to-top-on-open";
import {
  getProductReviews,
  getStoreProductBySlug,
  getStoreProducts
} from "@/lib/product-service";
import { ProductReviews } from "@/components/products/product-reviews";
import { getCurrentUser, getSessionToken } from "@/lib/session";

// Where the shop's admin panel lives, for the editor-only link below.
const ADMIN_URL = (
  process.env.NEXT_PUBLIC_ADMIN_URL ?? "https://al-kaiff-admin.pages.dev"
).replace(/\/$/, "");

type ProductDetailPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

// Pages are rendered on demand from the live catalogue, so nothing is baked in
// at build time — new products appear as soon as they are added in the admin panel.
export const dynamic = "force-dynamic";

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { slug } = await params;
  const product = await getStoreProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const [catalogue, { reviews, summary }, sessionToken, viewer] = await Promise.all([
    getStoreProducts(),
    getProductReviews(product.id),
    getSessionToken(),
    getCurrentUser()
  ]);
  // Shown to the shop's own admin account only; it opens the admin panel, which
  // asks for its own sign-in and does the editing and the checks there.
  const isAdmin = viewer?.role === "admin";

  // The same design in its other colours: pieces that share this one's colour
  // group, and are the same kind of piece. The kind is checked because a group
  // is only a word the shop typed — if it is ever reused for another design, a
  // ring must not turn up as a colour of an earring. The admin panel warns the
  // shop when it is about to join two kinds, so a real colour is never lost to
  // this.
  const group = product.colourGroup?.trim().toLowerCase() ?? "";
  const sameKind = (item: { category: string; subcategory: string | null }) =>
    item.category === product.category &&
    (item.subcategory ?? "").trim().toLowerCase() ===
      (product.subcategory ?? "").trim().toLowerCase();
  const colourOptions = group
    ? catalogue
        .filter((item) => (item.colourGroup ?? "").trim().toLowerCase() === group && sameKind(item))
        .sort((a, b) => (a.colourName ?? "").localeCompare(b.colourName ?? ""))
    : [];
  // Earrings beside earrings. The category alone was too broad: a pair of
  // jhumkas was being shown beside bracelets and rings because all three are
  // jewellery. Other colours of this same design are left out too — they are
  // already offered as swatches above, and the piece being read is never
  // suggested back to the client reading it.
  const kind = (product.subcategory ?? "").trim().toLowerCase();
  const colourSiblings = new Set(colourOptions.map((item) => item.id));
  const others = catalogue.filter(
    (item) => item.id !== product.id && !colourSiblings.has(item.id) && item.inStock
  );
  const similarProducts = others
    .filter((item) =>
      kind
        ? (item.subcategory ?? "").trim().toLowerCase() === kind
        : item.category === product.category
    )
    .slice(0, 12);
  const shownIds = new Set(similarProducts.map((item) => item.id));
  // The shop's own picks, which it ticks as featured, beyond what is already
  // shown above.
  const featuredProducts = others
    .filter((item) => item.featured && !shownIds.has(item.id))
    .slice(0, 12);
  // Every colour goes to the switcher, so choosing one changes the page in
  // place. A piece with no other colours is simply a list of one.
  const colours = colourOptions.length >= 2 ? colourOptions : [product];

  return (
    <>
      <ScrollToTopOnOpen />
      <Navbar />
      {product.offer ? (
        <div
          aria-label={product.offer.label}
          className="overflow-hidden bg-brand-gold py-3 text-white"
          role="img"
        >
          <div className="marquee-track flex w-max gap-16 pr-16 whitespace-nowrap font-serif text-lg font-bold sm:text-2xl">
            {Array.from({ length: 8 }).map((_, index) => (
              <span aria-hidden="true" key={index}>
                {product.offer!.label}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      <main className="mx-auto min-h-screen max-w-7xl px-5 pb-24 pt-8 sm:px-8 sm:pt-12 lg:px-10">
        <ProductColourSwitch
          adminUrl={isAdmin ? ADMIN_URL : null}
          initialId={product.id}
          options={colours}
        />
        <ProductReviews
          productId={product.id}
          productSlug={product.slug}
          reviews={reviews}
          signedIn={Boolean(sessionToken)}
          summary={summary}
        />

        <ProductRail products={similarProducts} title="You may also like" />
        <ProductRail products={featuredProducts} title="Featured pieces" />
        <div className="mt-12" />
      </main>
      <Footer />
    </>
  );
}
