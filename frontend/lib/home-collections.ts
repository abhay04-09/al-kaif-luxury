import type { Product } from "@/types/product";

// What the home page's boxes hold, kept in one place so that "View all" opens
// exactly the pieces its box was drawn from.

// Pieces whose names mark them as traditional work. The shop has no
// "traditional" tick of its own, so the name is what we go by.
const TRADITIONAL = /kundan|temple|antique|polki|meenakari|mangal|jhumka|chandbali|haar|bridal|royal|heritage/i;

// Pieces sold together as one product, which the shop says in the name.
// "Set in stone" is a way of fixing a stone, not a set.
const SET = /\bsets?\b(?!\s+in\b)/i;

export type HomeCollection = "new" | "best" | "traditional" | "sets";

export const HOME_COLLECTION_TITLES: Record<HomeCollection, string> = {
  new: "New Arrivals",
  best: "Best Sellers",
  traditional: "Traditional Collections",
  sets: "Combo Sets"
};

export function isHomeCollection(value: string | undefined): value is HomeCollection {
  return value === "new" || value === "best" || value === "traditional" || value === "sets";
}

/**
 * The shop's own ticks decide what is new. Until anything is ticked, the newest
 * pieces stand in so the box is never empty.
 */
export function pickNewArrivals(products: Product[], fallbackCount: number): Product[] {
  const available = products.filter((product) => product.inStock);
  const ticked = available.filter((product) => product.isNewArrival);
  return ticked.length > 0 ? ticked : available.slice(0, fallbackCount);
}

export function pickBestSellers(products: Product[]): Product[] {
  return products.filter((product) => product.inStock && product.featured);
}

export function pickTraditional(products: Product[]): Product[] {
  return products.filter((product) => product.inStock && TRADITIONAL.test(product.name));
}

export function pickSets(products: Product[]): Product[] {
  return products.filter((product) => product.inStock && SET.test(product.name));
}

export function pickHomeCollection(collection: HomeCollection, products: Product[]): Product[] {
  if (collection === "new") return pickNewArrivals(products, 60);
  if (collection === "best") return pickBestSellers(products);
  if (collection === "sets") return pickSets(products);
  return pickTraditional(products);
}
