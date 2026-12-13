import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { ProductCard } from "@/components/products/product-card";
import { JsonLd } from "@/components/seo/json-ld";
import { getCollectionProducts } from "@/lib/product-service";
import { absoluteUrl, metaDescription, SITE_NAME } from "@/lib/site";

// Built on first visit and kept, refreshed in the background every minute.
export const revalidate = 60;

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [];
}

type CollectionPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
};

const PER_PAGE = 24;

export async function generateMetadata({ params }: CollectionPageProps): Promise<Metadata> {
  const found = await getCollectionProducts((await params).slug);
  if (!found) return { title: `Not found | ${SITE_NAME}`, robots: { index: false } };
  const { collection } = found;
  const title = collection.seoTitle || `${collection.name} | ${SITE_NAME} Artificial Jewellery`;
  const description = metaDescription(
    collection.seoDescription ||
      collection.description ||
      `Shop the ${collection.name} collection at ${SITE_NAME}: handcrafted artificial jewellery delivered across India.`
  );
  const path = `/collections/${collection.id}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, images: collection.image ? [{ url: collection.image }] : undefined }
  };
}

export default async function CollectionPage({ params, searchParams }: CollectionPageProps) {
  const found = await getCollectionProducts((await params).slug);
  if (!found) notFound();
  const { collection, products } = found;

  const pageCount = Math.max(1, Math.ceil(products.length / PER_PAGE));
  const pageNumber = Math.min(Math.max(1, Number.parseInt((await searchParams).page ?? "1", 10) || 1), pageCount);
  const pageItems = products.slice((pageNumber - 1) * PER_PAGE, pageNumber * PER_PAGE);
  const url = absoluteUrl(`/collections/${collection.id}`);

  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: collection.name,
            url,
            mainEntity: {
              "@type": "ItemList",
              itemListElement: pageItems.map((product, index) => ({
                "@type": "ListItem",
                position: (pageNumber - 1) * PER_PAGE + index + 1,
                url: absoluteUrl(`/products/${product.slug}`)
              }))
            }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
              { "@type": "ListItem", position: 2, name: "Collections", item: absoluteUrl("/collections") },
              { "@type": "ListItem", position: 3, name: collection.name, item: url }
            ]
          }
        ]}
      />
      <Navbar />
      <main className="mx-auto min-h-screen max-w-7xl px-4 pb-20 pt-8 sm:px-8 sm:pt-12 lg:px-10">
        <nav aria-label="Breadcrumb" className="text-xs text-brand-muted">
          <Link className="hover:text-brand-gold" href="/collections">Collections</Link>
          <span className="mx-2">/</span>
          <span className="text-brand-text">{collection.name}</span>
        </nav>
        <div className="mt-4 text-center">
          <h1 className="font-serif text-3xl font-bold leading-tight text-brand-text sm:text-4xl">{collection.name}</h1>
          {collection.description ? (
            <p className="mx-auto mt-3 max-w-2xl whitespace-pre-line text-sm leading-6 text-brand-muted">
              {collection.description}
            </p>
          ) : null}
        </div>
        <p className="mt-8 border-y border-brand-border py-3 text-sm text-brand-muted">
          {products.length} {products.length === 1 ? "product" : "products"}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-10">
          {pageItems.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
        {pageCount > 1 && (
          <nav aria-label="Pages" className="mt-12 flex flex-wrap items-center justify-center gap-2 text-sm">
            {Array.from({ length: pageCount }, (_, index) => index + 1).map((n) => (
              <Link
                aria-current={n === pageNumber ? "page" : undefined}
                className={`min-w-10 border px-3 py-2 text-center ${
                  n === pageNumber
                    ? "border-brand-text bg-brand-text text-[#D4AF37]"
                    : "border-brand-border hover:border-brand-gold hover:text-brand-gold"
                }`}
                href={n === 1 ? `/collections/${collection.id}` : `/collections/${collection.id}?page=${n}`}
                key={n}
              >
                {n}
              </Link>
            ))}
          </nav>
        )}
      </main>
      <Footer />
    </>
  );
}
