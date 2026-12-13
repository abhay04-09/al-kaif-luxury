import type { NextConfig } from "next";
import path from "path";
import { withSentryConfig } from "@sentry/nextjs/config";

/**
 * Headers every response carries.
 *
 * The checkout was framable, which is all a clickjacking overlay needs, and
 * nothing told a browser to stop sniffing content types. None of this is
 * exotic; it was simply never set.
 */
const securityHeaders = [
  // The checkout must not be placed inside anyone else's page.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Nothing on the site needs a camera, a microphone, or a payment handler.
  // Location is asked for by name, from the address form, and nowhere else.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), payment=(), geolocation=(self)"
  },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }
];

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  images: {
    // Vercel's image optimiser answers 402 Payment Required on this account:
    // the plan's allowance is spent, so every size it had not already cached
    // came back broken. The maison resizes its own photographs instead — the
    // copies live in R2 beside the originals and are served by the Worker, so
    // there is no allowance to spend and nothing that can run out.
    loader: "custom",
    loaderFile: "./lib/image-loader.ts",
    // The widths the Worker actually keeps a copy at. Asking for anything else
    // only makes a browser download more than it can show.
    deviceSizes: [320, 640, 1080],
    imageSizes: [320],
    // Every host here can hand bytes to the image optimiser, so the list is
    // exactly the hosts we use and no wildcard beyond them. A "**.workers.dev"
    // entry used to sit here, which let anyone with a free Cloudflare
    // subdomain feed files to our own server.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com"
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com"
      },
      {
        // Product photos uploaded through the admin panel are served from R2
        // by the Worker API (/api/images/...).
        protocol: "https",
        hostname: "al-kaiff-api.adpatel8376.workers.dev"
      }
    ]
  },

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },

  // Second addresses for pages that already have one. Old links (search
  // results, payment-gateway forms, messages already sent) keep working and
  // land on the one address that is indexed. /refund and /shipping held an
  // older draft of the returns and delivery terms; the December 2026 policies
  // replace them.
  async redirects() {
    return [
      { source: "/privacy", destination: "/privacy-policy", permanent: true },
      { source: "/return-policy", destination: "/refund-policy", permanent: true },
      { source: "/terms-and-conditions", destination: "/terms", permanent: true },
      { source: "/contact", destination: "/query", permanent: true },
      { source: "/support", destination: "/query", permanent: true },
      { source: "/refund", destination: "/refund-policy", permanent: true },
      { source: "/shipping", destination: "/delivery-policy", permanent: true }
    ];
  }
};

// Sentry's build step uploads source maps so error reports point at the real
// line of code. It reads SENTRY_ORG, SENTRY_PROJECT and SENTRY_AUTH_TOKEN from
// the environment (set them in Vercel, never in the repo); without the token
// the upload is skipped and the site still builds.
export default withSentryConfig(nextConfig, {
  silent: !process.env.CI,
  widenClientFileUpload: true,
  telemetry: false,
  // Leave out the parts of the SDK this site does not use (performance
  // tracing, session replay, debug logging), so customers' phones do not
  // download them.
  bundleSizeOptimizations: {
    excludeTracing: true,
    excludeDebugStatements: true,
    excludeReplayIframe: true,
    excludeReplayShadowDom: true,
    excludeReplayWorker: true
  }
});
