import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { CollectionsSection } from "@/components/sections/collections-section";
import { getStoreCollections } from "@/lib/product-service";
import { SITE_NAME } from "@/lib/site";

export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/collections" },
  title: `Collections | ${SITE_NAME} Fine Jewellery & Perfumes`,
  description:
    "Explore AL-KAIF collections of handcrafted artificial jewellery: mangalsutras, earrings, chokers, necklace sets, combo offers and more."
};

export default async function CollectionsPage() {
  const collections = await getStoreCollections();

  return (
    <>
      <Navbar />
      <main className="min-h-screen">
        {collections.length === 0 ? (
          // Until the shop has set up collections, the category boxes stand in.
          <div className="bg-obsidian">
            <CollectionsSection />
          </div>
        ) : (
          <section className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-8 lg:px-10">
            <div className="text-center">
              <h1 className="font-serif text-3xl font-bold text-brand-text sm:text-4xl">Collections</h1>
              <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-brand-muted">
                Pieces chosen to be worn together, and the shop&apos;s favourite edits.
              </p>
            </div>
            <ul className="mt-10 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
              {collections.map((collection, index) => (
                <li key={collection.id}>
                  <Link className="group block" href={`/collections/${collection.id}`}>
                    <div className="relative aspect-square overflow-hidden border border-brand-border bg-brand-surface">
                      {collection.image ? (
                        <Image
                          alt={collection.name}
                          className="object-cover transition duration-300 group-hover:scale-105"
                          fill
                          priority={index < 3}
                          sizes="(min-width: 1024px) 33vw, 50vw"
                          src={collection.image}
                        />
                      ) : null}
                    </div>
                    <h2 className="mt-3 font-serif text-lg font-bold text-brand-text group-hover:text-brand-gold sm:text-xl">
                      {collection.name}
                    </h2>
                    <p className="text-xs text-brand-muted">
                      {collection.productCount} {collection.productCount === 1 ? "piece" : "pieces"}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
