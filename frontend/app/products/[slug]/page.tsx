import { notFound } from "next/navigation";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { ProductColourSwitch } from "@/components/products/product-colour-switch";
import { ProductRail } from "@/components/products/product-rail";
import { ScrollToTopOnOpen } from "@/components/products/scroll-to-top-on-open";
import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import type { ApiCategory } from "@/lib/api";
import {
  getProductReviews,
  getStoreCategories,
  getStoreProductBySlug,
  getStoreProducts
} from "@/lib/product-service";
import { absoluteUrl, displayName, metaDescription, SITE_NAME } from "@/lib/site";
import type { Product } from "@/types/product";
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

/** The words a search result and a shared link show for this piece. */
function describe(product: Product): string {
  if (product.description.trim()) return metaDescription(product.description);
  const kind = product.subcategory ? ` ${product.subcategory.replace(/-/g, " ")}` : "";
  return metaDescription(`${displayName(product.name)} —${kind} by ${SITE_NAME}. Shop online with delivery across India.`);
}

export async function generateMetadata({ params }: ProductDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getStoreProductBySlug(slug);
  if (!product) return { title: `Not found | ${SITE_NAME}`, robots: { index: false } };

  const name = displayName(product.name);
  const title = `${name} | ${SITE_NAME}`;
  const description = describe(product);
  const images = [product.image, ...product.gallery].filter(Boolean).slice(0, 4);
  const path = `/products/${product.slug}`;

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      images: images.map((url) => ({ url, alt: name }))
    },
    twitter: { card: "summary_large_image", title, description, images }
  };
}

/** Product and breadcrumb structured data, built only from what the shop entered. */
function productJsonLd(
  product: Product,
  summary: { count: number; average: number },
  categories: ApiCategory[]
) {
  const url = absoluteUrl(`/products/${product.slug}`);
  const group = categories.find((item) => item.id === product.category);
  const child = group?.children?.find((item) => item.id === product.subcategory);

  const productData: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: displayName(product.name),
    image: [product.image, ...product.gallery].filter(Boolean),
    description: describe(product),
    brand: { "@type": "Brand", name: SITE_NAME },
    url,
    offers: {
      "@type": "Offer",
      url,
      price: product.price,
      priceCurrency: product.currency,
      availability: product.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: SITE_NAME }
    }
  };
  if (product.sku) productData.sku = product.sku;
  if (product.colourName) productData.color = product.colourName;
  if (child?.name ?? group?.name) productData.category = child?.name ?? group?.name;
  // Only real reviews are counted; a piece with none carries no rating at all.
  if (summary.count > 0) {
    productData.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(summary.average.toFixed(1)),
      reviewCount: summary.count,
      bestRating: 5,
      worstRating: 1
    };
  }

  const crumbs = [{ name: "Home", url: absoluteUrl("/") }];
  if (group) {
    crumbs.push({
      name: group.name,
      url: absoluteUrl(`/products?category=${encodeURIComponent(group.id)}`)
    });
  }
  if (group && child) {
    crumbs.push({
      name: child.name,
      url: absoluteUrl(
        `/products?category=${encodeURIComponent(group.id)}&subcategory=${encodeURIComponent(child.id)}`
      )
    });
  }
  crumbs.push({ name: displayName(product.name), url });

  const breadcrumbData = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: crumb.url
    }))
  };

  return [productData, breadcrumbData];
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { slug } = await params;
  const product = await getStoreProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const [catalogue, { reviews, summary }, sessionToken, viewer, categories] = await Promise.all([
    getStoreProducts(),
    getProductReviews(product.id),
    getSessionToken(),
    getCurrentUser(),
    getStoreCategories()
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
      <JsonLd data={productJsonLd(product, summary, categories)} />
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
