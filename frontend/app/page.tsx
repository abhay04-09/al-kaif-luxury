import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { HeroSection } from "@/components/sections/hero-section";
import { HomeProductSections } from "@/components/sections/home-product-sections";
import { NewsletterSection } from "@/components/sections/newsletter-section";
import {
  getStoreCategories,
  getStoreCombos,
  getStoreProducts
} from "@/lib/product-service";

export default async function Home() {
  const [allProducts, categories, combos] = await Promise.all([
    getStoreProducts(),
    getStoreCategories(),
    getStoreCombos()
  ]);

  return (
    <>
      <Navbar />
      <main>
        <HeroSection />
        <HomeProductSections allProducts={allProducts} categories={categories} combos={combos} />
        <NewsletterSection />
      </main>
      <Footer />
    </>
  );
}
