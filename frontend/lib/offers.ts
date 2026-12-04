import type { Product } from "@/types/product";

// The same rules the server prices by (backend/src/lib/offers.ts). The server
// has the final say; this only shows the client what they will be charged.

export type StoreOffer = {
  id: string;
  category: string;
  tier: "all" | "classic" | "standard" | "premium";
  type: "percent" | "bogo";
  value: number;
  active: boolean;
};

/** A price band as /api/tiers sends it. */
export type OfferBand = { id: string; minINR?: number; maxINR?: number | null };

export function applyOffer(product: Product, offers: StoreOffer[], bands: OfferBand[]): Product {
  if (offers.length === 0) return product;
  const tier = bands.find(
    (band) =>
      product.price >= (band.minINR ?? 0) &&
      (band.maxINR === null || band.maxINR === undefined || product.price <= band.maxINR)
  )?.id;
  const matching = offers.filter(
    (offer) =>
      offer.active &&
      offer.category === product.subcategory &&
      (offer.tier === "all" || offer.tier === tier)
  );
  const offer = matching.find((item) => item.tier === tier) ?? matching[0];
  if (!offer) return product;

  if (offer.type === "bogo") {
    return { ...product, offer: { type: "bogo", label: "B1G1 FREE" } };
  }

  const price = Math.max(1, Math.round((product.price * (100 - offer.value)) / 100));
  return {
    ...product,
    basePrice: product.price,
    price,
    mrp: product.mrp ?? product.price,
    // "Extra" where the piece was already marked down from its MRP.
    offer: { type: "percent", label: `${product.mrp ? "EXTRA " : ""}${offer.value}% OFF` }
  };
}
