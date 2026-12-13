import { permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { ProductListing, listingHref, listingMetadata, type ListingParams } from "@/components/products/product-listing";

type ProductsPageProps = { searchParams: Promise<ListingParams> };

export async function generateMetadata({ searchParams }: ProductsPageProps): Promise<Metadata> {
  return listingMetadata(await searchParams);
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const params = await searchParams;
  // A category has its own page now. Links to the old address (search results,
  // shared messages, the menu of an older visit) are sent there for good.
  const target = listingHref({ ...params });
  if (!target.startsWith("/products")) permanentRedirect(target);
  return <ProductListing params={params} />;
}
