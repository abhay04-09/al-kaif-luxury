"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

/**
 * Visitor counts (Vercel Web Analytics) and real-device speed (Speed
 * Insights). Both are cookieless. They only report once enabled for the
 * project in the Vercel dashboard, and send nothing in local development.
 *
 * Before anything leaves the browser, what belongs to one client is taken out
 * of the address:
 * - sign-in callbacks are not recorded at all (their address can carry tokens);
 * - an order number becomes "[orderNumber]", so orders are counted, not named;
 * - query strings are dropped, except on the catalogue, where category and
 *   search are what make the numbers useful.
 */
function scrubUrl(address: string): string | null {
  const url = new URL(address);
  if (url.pathname.startsWith("/auth")) return null;

  url.pathname = url.pathname.replace(/^\/orders\/[^/]+/, "/orders/[orderNumber]");
  if (url.pathname !== "/products") url.search = "";
  url.hash = "";
  return url.toString();
}

/** Works for both packages' events: each carries the page address as `url`. */
function scrub<T extends { url: string }>(event: T): T | null {
  const url = scrubUrl(event.url);
  return url ? { ...event, url } : null;
}

export function SiteAnalytics() {
  return (
    <>
      <Analytics beforeSend={scrub} />
      <SpeedInsights beforeSend={scrub} />
    </>
  );
}
