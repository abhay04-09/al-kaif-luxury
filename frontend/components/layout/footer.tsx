import Link from "next/link";
import { Instagram, Mail, MapPin, Phone } from "lucide-react";
import { AlKaifMark } from "@/components/brand/al-kaif-mark";

const instagramUrl =
  "https://www.instagram.com/alkaif.jewellery?igsh=OG5jYnNxdGI0dGlm";

const quickLinks = [
  { label: "Collections", href: "/products" },
  { label: "Combo Offers", href: "/combos" },
  { label: "Cart", href: "/cart" },
  { label: "My Account", href: "/login" },
  { label: "Raise a Query", href: "/query" },
  { label: "FAQ", href: "/faq" },
  { label: "Terms & Conditions", href: "/terms" },
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Delivery Policy", href: "/delivery-policy" },
  { label: "Return & Refund Policy", href: "/refund-policy" }
];

export function Footer() {
  return (
    <footer className="border-t border-brand-border bg-brand-surface px-5 pt-14 sm:px-8 lg:px-10 transition-colors duration-300">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-3 lg:gap-16">
          {/* Customer care: how to reach the shop */}
          <div>
            <h2 className="text-sm font-bold text-brand-text">Customer Care</h2>

            <div className="mt-6 space-y-4 text-sm text-brand-muted">
              <a
                href="tel:+917096022333"
                className="flex items-center gap-3 transition hover:text-brand-gold"
              >
                <Phone className="h-4 w-4 shrink-0 text-brand-gold" strokeWidth={1.8} />
                +91 70960 22333
              </a>

              <a
                href="mailto:info@alkaif.in"
                className="flex items-center gap-3 transition hover:text-brand-gold"
              >
                <Mail className="h-4 w-4 shrink-0 text-brand-gold" strokeWidth={1.8} />
                info@alkaif.in
              </a>

              <a
                href={instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 transition hover:text-brand-gold"
              >
                <Instagram className="h-4 w-4 shrink-0 text-brand-gold" strokeWidth={1.8} />
                @alkaif.jewellery
              </a>

              <p className="flex items-start gap-3 leading-snug">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-gold" strokeWidth={1.8} />
                <span>
                  SHOP NO. 08, 1st FLOOR, DARBAR HOTEL, CHAR RASTA, above JAY SWADISHT HOTEL, near HP PERTOL PUMP, Phase 2, GIDC Vapi, Gujarat 396191
                </span>
              </p>
            </div>
          </div>

          {/* Quick links */}
          <div>
            <h2 className="text-sm font-bold text-brand-text">Quick Links</h2>

            <ul className="mt-6 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2">
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-brand-muted transition hover:text-brand-gold"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* About */}
          <div className="md:col-span-2 lg:col-span-1">
            <h2 className="text-sm font-bold text-brand-text">AL-KAIF</h2>

            <Link href="/" aria-label="AL-KAIF home" className="mt-4 inline-block">
              <AlKaifMark className="h-12 w-auto shrink-0 drop-shadow-sm sm:h-14" />
            </Link>

            <p className="mt-4 max-w-sm text-sm leading-7 text-brand-muted">
              AL-KAIF creates handcrafted artificial jewellery for those who value
              elegance, restraint, and enduring craft.
            </p>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-brand-border py-6 text-xs text-brand-muted sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-5 text-brand-text">
            <a
              href={instagramUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="AL-KAIF on Instagram"
              className="transition hover:text-brand-gold"
            >
              <Instagram className="h-5 w-5" strokeWidth={1.6} />
            </a>
            <a
              href="mailto:info@alkaif.in"
              aria-label="Email AL-KAIF"
              className="transition hover:text-brand-gold"
            >
              <Mail className="h-5 w-5" strokeWidth={1.6} />
            </a>
            <a
              href="tel:+917096022333"
              aria-label="Call AL-KAIF"
              className="transition hover:text-brand-gold"
            >
              <Phone className="h-5 w-5" strokeWidth={1.6} />
            </a>
          </div>

          <p>© 2026 AL-KAIF. All rights reserved. (Est. 1998)</p>
        </div>
      </div>
    </footer>
  );
}
