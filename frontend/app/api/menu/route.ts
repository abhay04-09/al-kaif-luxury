import { NextResponse } from "next/server";
import { getStoreCategories, getStoreProducts } from "@/lib/product-service";

export const dynamic = "force-dynamic";

/**
 * The category list for the phone menu: only what actually holds a piece, so a
 * client is never sent to an empty page. Counted here so that a phone is not
 * made to download the whole catalogue just to draw a menu.
 */
export async function GET() {
  const [categories, products] = await Promise.all([getStoreCategories(), getStoreProducts()]);

  const groups = categories
    .map((category) => {
      const pieces = products.filter((product) => product.category === category.id);
      return {
        id: category.id,
        name: category.name === "Fine Jewellery" ? "Artificial Jewellery" : category.name,
        count: pieces.length,
        children: (category.children ?? [])
          .map((child) => ({
            id: child.id,
            name: child.name,
            count: pieces.filter((product) => product.subcategory === child.id).length
          }))
          .filter((child) => child.count > 0)
      };
    })
    .filter((category) => category.count > 0);

  // The categories with a running offer on something in stock, and what to call it.
  const badges: Record<string, string> = {};
  for (const product of products) {
    if (!product.offer || !product.inStock || !product.subcategory) continue;
    badges[product.subcategory] ??= product.offer.label.replace("EXTRA ", "");
  }

  return NextResponse.json({ groups, badges });
}
