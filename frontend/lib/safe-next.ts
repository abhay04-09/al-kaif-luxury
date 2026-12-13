/**
 * Where a client may be sent after signing in.
 *
 * Only a path inside this site. Without the check, /login?next=//evil.example
 * would be a genuine AL-KAIF sign-in page that lands the client somewhere else
 * once they have typed their password — which is the shape of a phishing link,
 * and all the more convincing for the domain being real.
 *
 * Checking the first characters was not enough: browsers delete tabs and line
 * breaks from a URL and read "\" as "/", so "/<tab>/evil.example" became
 * "//evil.example" after the check had passed. Now the value is parsed the way
 * a browser would parse it, and must stay on this site.
 */
const BASE = "https://alkaif.invalid";

export function safeNext(value: string | null | undefined, fallback = "/orders"): string {
  if (!value) return fallback;
  // Control characters and backslashes have no place in a path of ours.
  if (/[\u0000-\u001f\u007f\\]/.test(value) || !value.startsWith("/")) return fallback;
  try {
    const url = new URL(value, BASE);
    if (url.origin !== BASE) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
