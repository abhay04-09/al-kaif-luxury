import "server-only";
import { apiGet, type ApiCategory, type ApiCombo, type ApiProduct } from "@/lib/api";
import { toCombo } from "@/lib/combos";
import { slugify, slugsById } from "@/lib/slug";
import { applyOffer, type OfferBand, type StoreOffer } from "@/lib/offers";
import type { Combo, Product, ProductCategory } from "@/types/product";

// Products are managed in the AL-KAIFF admin panel and served by the
// Cloudflare Worker API. This module is the only place that talks to it.

export { slugify };

/** Turns the specifications object into the bullet list the product page renders. */
function toDetails(product: ApiProduct): string[] {
  const details: string[] = [];
  const specs = product.specifications ?? {};

  for (const [key, value] of Object.entries(specs)) {
    if (!value) continue;
    // Measurements are worded as their own rows below, not as "Dimensions notes".
    if (key === "dimensions") continue;
    const label = key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

    if (typeof value === "string" || typeof value === "number") {
      details.push(`${label}: ${value}`);
    } else if (typeof value === "object") {
      for (const [innerKey, innerValue] of Object.entries(value as Record<string, unknown>)) {
        if (innerValue) {
          details.push(`${innerKey.replace(/^./, (c) => c.toUpperCase())} notes: ${innerValue}`);
        }
      }
    }
  }

  const dimensions = specs.dimensions as
    | { length?: string; height?: string; width?: string; unit?: string }
    | undefined;
  if (dimensions && typeof dimensions === "object") {
    const unit = dimensions.unit === "in" ? "inch" : dimensions.unit || "cm";
    const rows: [string, string | undefined][] = [
      ["Length", dimensions.length],
      ["Height", dimensions.height],
      ["Width", dimensions.width]
    ];
    for (const [label, value] of rows) {
      if (value) details.push(`${label}: ${value} ${unit}`);
    }
  }

  if (product.artisanStory) details.push(product.artisanStory);
  if (product.sku) details.push(`SKU: ${product.sku}`);

  return details;
}

function normalize(product: ApiProduct, slug?: string): Product {
  const specs = (product.specifications ?? {}) as Record<string, unknown>;

  return {
    id: product.id,
    // The backend has no slug column, so one is derived from the name (and the
    // id, where two pieces share a name) — see slugsById.
    slug: slug ?? (slugify(product.name) || product.id),
    name: product.name,
    category: product.category,
    collection: product.subtitle || product.category,
    price: Math.round(product.priceINR),
    // Only a genuine reduction is carried through; anything at or below the
    // selling price would print a strikethrough that says nothing.
    mrp:
      product.mrpINR && product.mrpINR > product.priceINR
        ? Math.round(product.mrpINR)
        : null,
    currency: "INR",
    image: product.image,
    gallery: product.secondaryImages ?? [],
    description: product.description,
    details: toDetails(product),
    material: typeof specs.material === "string" ? specs.material : "",
    inStock: product.inStock ?? true,
    stockQuantity:
      product.stockQuantity === null || product.stockQuantity === undefined
        ? null
        : Number(product.stockQuantity),
    lowStockThreshold: product.lowStockThreshold ?? 3,
    netQuantity: product.netQuantity ?? null,
    featured: Boolean(product.featured),
    subcategory: product.subcategory?.trim() || null,
    colourName: product.colourName?.trim() || null,
    colourGroup: product.colourGroup?.trim() || null,
    colourHex: /^#[0-9a-f]{6}$/i.test(product.colourHex ?? "") ? product.colourHex! : null,
    isNewArrival: Boolean(product.isNewArrival),
    sizes: product.sizes ?? [],
    sku: product.sku?.trim() || undefined
  };
}

/** The offers running now and the bands they may name. No offers is not an error. */
async function getOfferRules(): Promise<{ offers: StoreOffer[]; bands: OfferBand[] }> {
  const offers = (await apiGet<StoreOffer[]>("/api/offers", 30)) ?? [];
  const bands = offers.length > 0 ? ((await apiGet<OfferBand[]>("/api/tiers", 300)) ?? []) : [];
  return { offers, bands };
}

async function fetchProducts(
  category?: ProductCategory,
  subcategory?: string,
  tier?: string
): Promise<Product[]> {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (subcategory) params.set("subcategory", subcategory);
  if (tier) params.set("tier", tier);
  const query = params.toString();

  const products = await apiGet<ApiProduct[]>(`/api/products${query ? `?${query}` : ""}`);
  if (!products) return [];

  // A filtered list cannot tell whether a piece shares its name with one that
  // was filtered out, so addresses are always worked out from the whole shop.
  // The request is the one every unfiltered page makes, so it is served from
  // the cache.
  const whole = query ? ((await apiGet<ApiProduct[]>("/api/products")) ?? products) : products;
  const slugs = slugsById(whole);
  const { offers, bands } = await getOfferRules();
  return products.map((product) =>
    applyOffer(normalize(product, slugs.get(product.id)), offers, bands)
  );
}

export async function getStoreProducts(
  category?: ProductCategory,
  subcategory?: string,
  tier?: string
): Promise<Product[]> {
  return fetchProducts(category, subcategory, tier);
}

export type PriceBand = {
  id: string;
  name: string;
  description: string;
  /** The band's bounds, so a band holding nothing can be left out. */
  minINR?: number;
  maxINR?: number | null;
};

/**
 * The price bands and where they sit, asked of the API rather than repeated
 * here. The shop can move a threshold from the panel, and this follows.
 */
export async function getPriceTiers(): Promise<PriceBand[]> {
  return (await apiGet<PriceBand[]>("/api/tiers", 300)) ?? [];
}

export async function getFeaturedStoreProducts(): Promise<Product[]> {
  const products = await fetchProducts();
  const featured = products.filter((product) => product.featured);
  // If nothing is flagged as featured yet, show the newest pieces instead of an empty row.
  return featured.length > 0 ? featured : products.slice(0, 4);
}

export async function getStoreProductBySlug(slug: string): Promise<Product | undefined> {
  const products = await fetchProducts();
  return products.find((product) => product.slug === slug);
}

export async function getStoreProductById(id: string): Promise<Product | undefined> {
  const product = await apiGet<ApiProduct>(`/api/products/${id}`);
  if (!product) return undefined;
  const { offers, bands } = await getOfferRules();
  return applyOffer(normalize(product), offers, bands);
}

/** Top-level categories (with their sub-categories) as configured in the admin panel. */
export async function getStoreCategories(): Promise<ApiCategory[]> {
  return (await apiGet<ApiCategory[]>("/api/categories")) ?? [];
}

/** The combo offers the shop has set up, with the pieces each may be chosen from. */
export async function getStoreCombos(): Promise<Combo[]> {
  const combos = await apiGet<ApiCombo[]>("/api/combos", 30);
  return (combos ?? []).map(toCombo);
}

export type StoreReview = {
  id: string;
  authorName: string;
  rating: number;
  body: string;
  pinned: boolean;
  verifiedPurchase: boolean;
  createdAt: string;
};

export type StoreReviewSummary = {
  count: number;
  average: number;
  breakdown: { stars: number; count: number }[];
};

/** The cache tag on one piece's reviews, cleared when a review is posted. */
export function reviewsTag(productId: string): string {
  return `reviews:${productId}`;
}

/**
 * What clients have said about a piece.
 *
 * Read on every product page, so a short cache: a review posted a minute ago
 * appearing a minute late is fine, and asking the API on every visit is not.
 * An unreachable API leaves the section empty rather than failing the page.
 */
export async function getProductReviews(
  productId: string
): Promise<{ reviews: StoreReview[]; summary: StoreReviewSummary }> {
  const data = await apiGet<{ reviews: StoreReview[]; summary: StoreReviewSummary }>(
    `/api/products/${encodeURIComponent(productId)}/reviews`,
    30,
    [reviewsTag(productId)]
  );
  return (
    data ?? {
      reviews: [],
      summary: { count: 0, average: 0, breakdown: [] }
    }
  );
}
