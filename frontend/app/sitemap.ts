import type { MetadataRoute } from "next";
import {
  getStoreCategories,
  getStoreCollections,
  getStoreCombos,
  getStoreProducts
} from "@/lib/product-service";
import { SITE_URL } from "@/lib/site";

/**
 * Every page a search engine should know about: the shop's own pages, one
 * listing per category that has something in it, every piece on sale and
 * every combo. Built from the live catalogue and refreshed hourly, so a piece
 * added in the admin panel is listed without a deploy.
 */
export const revalidate = 3600;

/** The pages that hold the shop's words rather than its catalogue. */
const STATIC_PAGES: { path: string; priority: number }[] = [
  { path: "/", priority: 1 },
  { path: "/products", priority: 0.9 },
  { path: "/collections", priority: 0.8 },
  { path: "/combos", priority: 0.8 },
  { path: "/reviews", priority: 0.6 },
  { path: "/faq", priority: 0.5 },
  { path: "/query", priority: 0.4 },
  { path: "/terms", priority: 0.2 },
  { path: "/privacy-policy", priority: 0.2 },
  { path: "/delivery-policy", priority: 0.2 },
  { path: "/refund-policy", priority: 0.2 }
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, combos, collections] = await Promise.all([
    getStoreProducts(),
    getStoreCategories(),
    getStoreCombos(),
    getStoreCollections()
  ]);
  const now = new Date();

  const pages: MetadataRoute.Sitemap = STATIC_PAGES.map(({ path, priority }) => ({
    url: `${SITE_URL}${path}`,
    lastModified: now,
    changeFrequency: path === "/" || path === "/products" ? "daily" : "monthly",
    priority
  }));

  // A category page with nothing in it is a thin page; leave it out.
  const stocked = new Set(products.map((p) => `${p.category}|${p.subcategory ?? ""}`));
  const categoryHas = (id: string) => products.some((p) => p.category === id);
  for (const group of categories) {
    if (!categoryHas(group.id)) continue;
    pages.push({
      url: `${SITE_URL}/category/${encodeURIComponent(group.id)}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8
    });
    for (const child of group.children ?? []) {
      if (!stocked.has(`${group.id}|${child.id}`)) continue;
      pages.push({
        url: `${SITE_URL}/category/${encodeURIComponent(child.id)}`,
        lastModified: now,
        changeFrequency: "daily",
        priority: 0.7
      });
    }
  }

  for (const product of products) {
    pages.push({
      url: `${SITE_URL}/products/${product.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.6,
      images: [product.image, ...product.gallery].filter(Boolean).slice(0, 5)
    });
  }

  for (const collection of collections) {
    pages.push({
      url: `${SITE_URL}/collections/${encodeURIComponent(collection.id)}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7
    });
  }

  for (const combo of combos) {
    pages.push({
      url: `${SITE_URL}/combos/${encodeURIComponent(combo.id)}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.5
    });
  }

  return pages;
}
