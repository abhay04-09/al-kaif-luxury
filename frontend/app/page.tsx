import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { HeroSection } from "@/components/sections/hero-section";
import { HomeProductSections } from "@/components/sections/home-product-sections";
import { NewsletterSection } from "@/components/sections/newsletter-section";
import { JsonLd } from "@/components/seo/json-ld";
import { absoluteUrl, CONTACT, SITE_NAME, SITE_URL } from "@/lib/site";
import {
  getStoreCategories,
  getStoreCombos,
  getStoreProducts
} from "@/lib/product-service";

export const metadata = {
  alternates: { canonical: "/" }
};

/** Who the shop is and how to search it, for search engines. Same details as the footer. */
const siteJsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: SITE_URL,
    logo: absoluteUrl("/brand/al-kaif-logo.png"),
    email: CONTACT.email,
    telephone: CONTACT.phone,
    sameAs: [CONTACT.instagram],
    contactPoint: {
      "@type": "ContactPoint",
      telephone: CONTACT.phone,
      email: CONTACT.email,
      contactType: "customer service",
      areaServed: "IN"
    }
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE_URL}/products?search={search_term_string}`,
      "query-input": "required name=search_term_string"
    }
  }
];

export default async function Home() {
  const [allProducts, categories, combos] = await Promise.all([
    getStoreProducts(),
    getStoreCategories(),
    getStoreCombos()
  ]);

  return (
    <>
      <JsonLd data={siteJsonLd} />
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
