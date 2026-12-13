/**
 * The shop's public address and the facts search engines are told about it.
 *
 * Kept in one place so the sitemap, robots.txt, canonical links and the
 * structured data can never disagree. The bare domain redirects to www, so
 * www is the address every link names.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.alkaif.in").replace(
  /\/$/,
  ""
);

export const SITE_NAME = "AL-KAIF";

/** The picture shown when a page with no photograph of its own is shared. */
export const DEFAULT_SHARE_IMAGE = "/media/hero-jhumkas.jpg";

/** The same details the footer prints. */
export const CONTACT = {
  phone: "+91-7096022333",
  email: "info@alkaif.in",
  instagram: "https://www.instagram.com/alkaif.jewellery"
};

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

/**
 * A product name as a search result should show it. Names are often typed in
 * capitals with stray spaces ("CRYSTAL SWIRL RING "); those become
 * "Crystal Swirl Ring". A name typed in mixed case is left as typed.
 */
export function displayName(name: string): string {
  const clean = name.replace(/\s+/g, " ").trim();
  const letters = clean.replace(/[^A-Za-z]/g, "");
  if (letters.length < 2 || letters !== letters.toUpperCase()) return clean;
  return clean.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, gap, ch) => gap + ch.toUpperCase());
}

/**
 * Turns shop copy into a search-result snippet: one line, at most ~155
 * characters, cut at a word. Product descriptions are often typed in capitals,
 * which reads as shouting in a result, so those are put in sentence case.
 */
export function metaDescription(text: string, max = 155): string {
  let clean = text.replace(/\s+/g, " ").trim();
  const letters = clean.replace(/[^A-Za-z]/g, "");
  if (letters.length > 10 && letters === letters.toUpperCase()) {
    clean = clean.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g, (_, gap, ch) => gap + ch.toUpperCase());
  }
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.-]+$/, "")}…`;
}
