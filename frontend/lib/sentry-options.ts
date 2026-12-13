import type { BrowserOptions } from "@sentry/nextjs";

/**
 * Settings shared by the browser, server and edge Sentry setups.
 *
 * Sentry stays off until NEXT_PUBLIC_SENTRY_DSN is set (in Vercel's
 * environment variables), and always off in local development, so nothing is
 * sent from a developer's machine.
 *
 * What it may collect is narrowed on purpose. By default the SDK attaches the
 * visitor's IP and identity, cookies, request headers and request bodies, and
 * on this shop a checkout body holds a name, phone number and address. An
 * error report needs the stack trace, the page and the browser, not those.
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

export const sentryOptions = {
  dsn,
  enabled: Boolean(dsn) && process.env.NODE_ENV === "production",
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
  // Errors only. No performance tracing: Vercel Speed Insights already
  // measures speed on real devices, and leaving tracing out keeps Sentry's
  // share of the page's JavaScript small (see bundleSizeOptimizations in
  // next.config.ts).
  dataCollection: {
    userInfo: false,
    cookies: false,
    // Only the browser's name and version, so a report says "Chrome on
    // Android"; no other request or response header.
    httpHeaders: { request: { allow: ["user-agent"] }, response: false },
    httpBodies: [],
    urlQueryParams: false
  }
} satisfies BrowserOptions;
