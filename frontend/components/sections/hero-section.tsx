"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

// The home page banners. To change one, drop the image in public/banners and
// edit this list; the whole banner is a link to `href`.
//
// `image` is the banner for every screen: 1600 x 900 px (16 : 9), shown whole on
// phones and desktops alike, so keep it that shape. `mobileImage` is optional, a
// portrait picture about 780 x 1040 px (3 : 4) shown on phones instead.
const banners: {
  id: string;
  image: string;
  mobileImage?: string;
  alt: string;
  href: string;
}[] = [
  {
    // First slide: the customer-trust banner, linking to the reviews page.
    id: "customer-trust",
    image: "/banners/customer-trust.webp",
    alt: "AL-KAIF Jewellery by Ebazaar4u — gold-tone necklace, jhumkas and bangles",
    href: "/reviews"
  },
  {
    id: "earring-edit",
    image: "/banners/elegance-in-every-detail.webp",
    alt: "The Earring Edit — Elegance in every detail",
    href: "/category/earrings"
  },
  {
    id: "brass-elegance",
    image: "/banners/timeless-brass-elegance.webp",
    alt: "Timeless Brass Elegance — AL-KAIF artificial jewellery",
    href: "/category/rings"
  },
  {
    id: "mangalsutra",
    image: "/banners/timeless-mangalsutra.webp",
    alt: "Timeless Mangalsutra — a symbol of love, a bond forever",
    href: "/category/mangalsutra"
  },
  {
    // Made from the 2 : 1 original at the same 1600 x 900 as the others: the
    // picture is kept whole and the background is carried on above and below.
    id: "customer-reviews",
    image: "/banners/customer-reviews.webp",
    alt: "Customer Reviews — real people, real experiences at AL-KAIF",
    href: "/reviews"
  }
];

const AUTOPLAY_MS = 5000;

export function HeroSection() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  const goTo = useCallback((index: number) => {
    const track = trackRef.current;
    const slide = track?.children[index] as HTMLElement | undefined;
    if (!track || !slide) return;
    track.scrollTo({
      left: slide.offsetLeft - (track.clientWidth - slide.clientWidth) / 2,
      behavior: "smooth"
    });
  }, []);

  // Follow the swipe: whichever banner sits nearest the middle is the active one.
  const onScroll = () => {
    const track = trackRef.current;
    if (!track) return;
    const middle = track.scrollLeft + track.clientWidth / 2;
    let nearest = 0;
    let best = Infinity;
    Array.from(track.children).forEach((child, index) => {
      const el = child as HTMLElement;
      const distance = Math.abs(el.offsetLeft + el.clientWidth / 2 - middle);
      if (distance < best) {
        best = distance;
        nearest = index;
      }
    });
    setActive(nearest);
  };

  useEffect(() => {
    if (paused || banners.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => goTo((active + 1) % banners.length), AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [active, paused, goTo]);

  return (
    // Edge to edge and flush against the header: no side gaps, no peeking
    // neighbours. Wide and shallow on a desktop, as on the reference site.
    <section
      className="relative w-full"
      aria-roledescription="carousel"
      aria-label="Featured collections"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      <div
        ref={trackRef}
        onScroll={onScroll}
        className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {banners.map((banner, index) => (
          <Link
            key={banner.id}
            href={banner.href}
            aria-label={banner.alt}
            // The banners are drawn at 16 : 9, so the slot is 16 : 9 too and the
            // whole picture shows — logo, text, badges and button — on every
            // screen. On a wide, short screen the slot stops at the height of
            // the window (less the announcement strip and header, about 7.5rem) instead of running below it; the
            // picture then sits whole in the middle, and a blurred copy of it
            // fills the sides, so nothing is cut and there are no bare bars.
            className={`relative w-full shrink-0 snap-center overflow-hidden bg-brand-bg md:aspect-video md:max-h-[calc(100svh-7.5rem)] ${
              banner.mobileImage ? "aspect-[3/4]" : "aspect-video"
            }`}
          >
            <Image
              src={banner.image}
              alt=""
              aria-hidden
              fill
              sizes="100vw"
              className={`scale-110 object-cover blur-2xl ${banner.mobileImage ? "hidden md:block" : ""}`}
            />
            <Image
              src={banner.image}
              alt={banner.alt}
              fill
              priority={index === 0}
              sizes="100vw"
              className={`object-contain ${banner.mobileImage ? "hidden md:block" : ""}`}
            />
            {banner.mobileImage ? (
              <Image
                src={banner.mobileImage}
                alt={banner.alt}
                fill
                priority={index === 0}
                sizes="100vw"
                className="object-cover md:hidden"
              />
            ) : null}
          </Link>
        ))}
      </div>

      {/* A round button at the foot of the banner that carries the client down
          to the pieces. Inside the banner, so it is in view on a short screen. */}
      <button
        aria-label="Scroll down to the collections"
        className="absolute bottom-3 left-1/2 z-10 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full bg-brand-gold text-white shadow-md transition hover:bg-brand-gold-hover sm:h-11 sm:w-11"
        onClick={() =>
          document.getElementById("home-products")?.scrollIntoView({ behavior: "smooth", block: "start" })
        }
        type="button"
      >
        <ChevronDown className="h-5 w-5" strokeWidth={2} />
      </button>

      {banners.length > 1 && (
        <>
          <button
            onClick={() => goTo((active - 1 + banners.length) % banners.length)}
            className="absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm transition hover:bg-brand-gold hover:text-black md:grid lg:left-6"
            aria-label="Previous banner"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={() => goTo((active + 1) % banners.length)}
            className="absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm transition hover:bg-brand-gold hover:text-black md:grid lg:right-6"
            aria-label="Next banner"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* The dots sit on the banner itself, in the corner, so they take no
              row of their own and cover none of its lettering. Only the dots
              take a tap; the strip around them lets it through to the banner. */}
          <div className="pointer-events-none absolute bottom-1.5 right-2 flex items-center gap-1.5 rounded-full bg-black/45 px-2 py-1 sm:bottom-3 sm:right-4 sm:gap-2 sm:px-3 sm:py-1.5">
            {banners.map((banner, index) => (
              <button
                key={banner.id}
                onClick={() => goTo(index)}
                aria-label={`Show banner ${index + 1}`}
                aria-current={active === index}
                className={`pointer-events-auto h-1.5 rounded-full transition-all duration-300 sm:h-2.5 ${
                  active === index
                    ? "w-4 bg-brand-gold sm:w-7"
                    : "w-1.5 bg-white/70 hover:bg-white sm:w-2.5"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
