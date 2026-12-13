import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * Lets search engines read the shop, and keeps them out of pages that belong
 * to one signed-in client (bag, checkout, orders, account) and the API.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/auth/",
        "/cart",
        "/checkout",
        "/orders",
        "/profile",
        "/login",
        "/signup"
      ]
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL
  };
}
