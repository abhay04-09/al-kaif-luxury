import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Cinzel, Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { SiteAnalytics } from "@/components/analytics/site-analytics";
import { SessionProvider } from "@/components/auth/session-provider";
import { WhatsAppButton } from "@/components/layout/whatsapp-button";
import { SmoothScrollProvider } from "@/components/motion/smooth-scroll-provider";
import { Snowfall } from "@/components/motion/snowfall";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { DEFAULT_SHARE_IMAGE, SITE_NAME, SITE_URL } from "@/lib/site";

const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-display",
  display: "swap"
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-accent",
  display: "swap"
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap"
});

// No canonical here on purpose: a canonical set at the root is inherited by
// every page that does not set its own, which would point them all at "/".
// And no og:title, so a page that sets only a title is shared under that
// title rather than the home page's.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "AL-KAIF | Artificial Jewellery & Luxury Craftsmanship",
  description:
    "Official AL-KAIF e-commerce store. Handcrafted Kundan, Meenakari, Bangles, Earrings, and Fine Jewellery.",
  applicationName: SITE_NAME,
  openGraph: {
    siteName: SITE_NAME,
    locale: "en_IN",
    type: "website",
    images: [{ url: DEFAULT_SHARE_IMAGE, alt: "AL-KAIF jewellery" }]
  },
  twitter: {
    card: "summary_large_image",
    images: [DEFAULT_SHARE_IMAGE]
  },
  icons: {
    icon: [
      { url: "/icon.png" },
      { url: "/brand/al-kaif-logo.png" }
    ],
    shortcut: "/brand/al-kaif-logo.png",
    apple: "/apple-icon.png"
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${cinzel.variable} ${cormorant.variable} ${jakarta.variable}`}
    >
      <body>
        <SessionProvider>
          <ThemeProvider>
            <SmoothScrollProvider>{children}</SmoothScrollProvider>
            <WhatsAppButton />
            {/* Winter snow on every page; switches itself off after its end date. */}
            <Snowfall />
          </ThemeProvider>
        </SessionProvider>
        <SiteAnalytics />
      </body>
    </html>
  );
}
