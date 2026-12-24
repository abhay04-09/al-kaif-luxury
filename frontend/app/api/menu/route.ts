import { NextResponse } from "next/server";
import { getStoreCategories, getStoreProducts } from "@/lib/product-service";
import { gendersOf } from "@/lib/gender";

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
          .map((child) => {
            const inside = pieces.filter((product) => product.subcategory === child.id);
            // Who the category's pieces are for, for the figures beside its name.
            return { id: child.id, name: child.name, count: inside.length, genders: gendersOf(inside) };
          })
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

  // The API not answering looks like an empty shop. That must not be cached.
  if (groups.length === 0) {
    return NextResponse.json({ error: "Menu unavailable" }, { status: 503 });
  }

  // The whole catalogue takes seconds to read, so the finished menu is kept at
  // the edge: a phone gets the last copy at once while a new one is made behind it.
  return NextResponse.json(
    { groups, badges },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=86400" } }
  );
}
