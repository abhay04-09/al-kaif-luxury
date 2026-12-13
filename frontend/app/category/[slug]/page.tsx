import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ProductListing, listingMetadata, type ListingParams } from "@/components/products/product-listing";
import { getStoreCategories } from "@/lib/product-service";

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Omit<ListingParams, "category" | "subcategory">>;
};

/** The category and, for a type of piece, the category it sits in. */
async function resolve(slug: string): Promise<{ category: string; subcategory?: string } | null> {
  const categories = await getStoreCategories();
  for (const group of categories) {
    if (group.id === slug) return { category: group.id };
    const child = group.children?.find((item) => item.id === slug);
    if (child) return { category: group.id, subcategory: child.id };
  }
  return null;
}

export async function generateMetadata({ params, searchParams }: CategoryPageProps): Promise<Metadata> {
  const found = await resolve((await params).slug);
  if (!found) return { robots: { index: false } };
  return listingMetadata({ ...(await searchParams), ...found });
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const found = await resolve((await params).slug);
  if (!found) notFound();
  const { search, query, collection, ...rest } = await searchParams;
  void search; void query; void collection;
  return <ProductListing params={{ ...rest, ...found }} />;
}
