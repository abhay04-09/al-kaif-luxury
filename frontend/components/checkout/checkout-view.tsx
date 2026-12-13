"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  Gift,
  Loader2,
  Lock,
  ShieldCheck,
  Truck
} from "lucide-react";
import { useSession } from "@/components/auth/session-provider";
import { UseMyLocation } from "@/components/location/use-my-location";
import { getCartSummary, toOrderItem } from "@/lib/cart";
import { useCatalogue } from "@/lib/use-catalogue";
import type { CartItem } from "@/types/product";

const CART_KEY = "al-kaif-cart";
const RAZORPAY_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

// Catalogue prices already include GST, so the listed sum is what is charged.
// The rate is mirrored here only to show the client how much of that sum is
// tax; it is never added on top. The Worker prices the order either way.
const GST_RATE = 0.03;

type PaymentMethod = "Razorpay" | "COD";

type ShippingQuote = {
  shippingINR: number;
  codFeeINR: number;
  source: "courier" | "flat" | "free";
  courier: string | null;
  estimatedDelivery: string | null;
  freeAboveINR: number;
  /** The coupon as the Worker applied it, when one was typed and it applies. */
  coupon?: { code: string; discountINR: number } | null;
  couponError?: string | null;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const inr = (value: number) => `₹${value.toLocaleString("en-IN")}`;

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = RAZORPAY_SCRIPT;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const fieldClass =
  "min-h-12 w-full border border-graphite bg-obsidian px-4 text-porcelain outline-none transition placeholder:text-mist/50 focus:border-gold-light";
const labelClass =
  "mb-2 block text-[0.62rem] uppercase tracking-luxury text-gold-light";

function StepHeading({ step, title }: { step: string; title: string }) {
  return (
    <div className="mb-6 flex items-center gap-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gold/40 font-serif text-sm text-gold">
        {step}
      </span>
      <h2 className="font-serif text-2xl text-porcelain">{title}</h2>
      <span className="h-px flex-1 bg-graphite" />
    </div>
  );
}

export function CheckoutView() {
  const router = useRouter();
  const { user, status } = useSession();
  const { catalogue, combos, isLoading } = useCatalogue();

  const [items, setItems] = useState<CartItem[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("Razorpay");
  const [giftWrapped, setGiftWrapped] = useState(false);
  // The code as typed, and the one the client pressed Apply on.
  const [couponInput, setCouponInput] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponState, setCouponState] = useState<{
    discountINR: number;
    error: string | null;
    checking: boolean;
  }>({ discountINR: 0, error: null, checking: false });
  const [error, setError] = useState<string | null>(null);
  const [isPlacing, setIsPlacing] = useState(false);
  // The address in the parts a courier reads it in. One box let a client type
  // "Bardoli" and nothing else, and let the location button fill a street that
  // looked like a whole address. The flat is its own field now, and it is the
  // one field the location button never touches.
  const [flat, setFlat] = useState(user?.address ?? "");
  const [area, setArea] = useState("");
  const [landmark, setLandmark] = useState("");
  const [city, setCity] = useState("");
  const [addressState, setAddressState] = useState("");
  // A saved address is one line of text, so the only part that can be read back
  // out of it reliably is the pin code.
  const [pincode, setPincode] = useState(
    (user?.address ?? "").match(/\b(\d{6})\b/)?.[1] ?? ""
  );
  const [quote, setQuote] = useState<ShippingQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  // What the location button filled in, kept so the client cannot submit an
  // address that is only what a satellite guessed.
  const [geo, setGeo] = useState<{
    latitude: number;
    longitude: number;
    accuracy: number;
    at: string;
  } | null>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(CART_KEY);
      setItems(stored ? (JSON.parse(stored) as CartItem[]) : []);
    } catch {
      setItems([]);
    }
    setCartReady(true);
  }, []);

  // The session arrives after the first render, so a saved address has to be
  // filled in when it lands — but only into fields the client has not touched.
  const savedAddress = user?.address ?? "";
  useEffect(() => {
    if (!savedAddress) return;
    setFlat((current) => current || savedAddress);
    setPincode(
      (current) => current || savedAddress.match(/\b(\d{6})\b/)?.[1] || ""
    );
  }, [savedAddress]);

  const summary = useMemo(
    () => getCartSummary(items, catalogue, combos),
    [items, catalogue, combos]
  );

  // Memoised, and it matters: this list is a dependency of the delivery quote
  // below. A fresh array every render made that effect fire on every render,
  // which set state, which rendered again — a loop that hammered the courier
  // and swallowed every keystroke in the PIN field.
  const payableLines = useMemo(
    () => summary.lines.filter((line) => line.product.inStock),
    [summary.lines]
  );
  const goods = summary.subtotal;
  const tax = goods - Math.round(goods / (1 + GST_RATE));

  const orderItems = useMemo(
    () => payableLines.map(toOrderItem),
    [payableLines]
  );

  // Compared by value, not by identity. Even if the list above is rebuilt, an
  // unchanged basket must not send the checkout back to the courier.
  const itemsKey = useMemo(() => JSON.stringify(orderItems), [orderItems]);

  // Delivery is priced by the maison, never by this page: the figure shown here
  // is only what to display. The Worker prices the order again when it is
  // placed, so nothing a browser sends can lower what is charged.
  useEffect(() => {
    if (orderItems.length === 0) return;
    const digits = pincode.replace(/\D/g, "");
    const hasPin = digits.length === 6;

    // No pin code, no quote. A flat number shown before the courier has been
    // asked is a guess wearing the clothes of a price. A coupon is still
    // checked, so the client hears at once whether it applies.
    if (!hasPin) {
      setQuote(null);
      setQuoting(false);
      if (!couponCode) return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      if (hasPin) setQuoting(true);
      if (couponCode) setCouponState((current) => ({ ...current, checking: true }));
      try {
        // Through this site's server, so the session goes with it: some
        // coupons are limited per customer.
        const res = await fetch("/api/checkout/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            items: orderItems,
            pincode: hasPin ? digits : undefined,
            paymentMethod: method,
            couponCode: couponCode || undefined
          })
        });
        if (res.ok) {
          const data = (await res.json()) as ShippingQuote;
          if (hasPin) setQuote(data);
          setCouponState({
            discountINR: data.coupon?.discountINR ?? 0,
            error: couponCode ? data.couponError ?? null : null,
            checking: false
          });
        }
      } catch {
        // An unreachable quote leaves the last one standing; the order is
        // priced by the Worker regardless.
      } finally {
        setQuoting(false);
        setCouponState((current) => ({ ...current, checking: false }));
      }
    }, 400);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, pincode, method, couponCode]);

  const shipping = quote?.shippingINR ?? 0;
  const codFee = quote?.codFeeINR ?? 0;
  // Only a coupon the Worker accepted is taken off; the Worker prices the
  // order again when it is placed, with the same code.
  const couponDiscount = couponCode && !couponState.error ? couponState.discountINR : 0;
  const total = goods - couponDiscount + shipping + codFee;

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (payableLines.length === 0) {
      setError("Your bag has nothing available to purchase.");
      return;
    }

    // A satellite fix finds a street, never a doorway, so the flat is the one
    // field the location button leaves empty — and the one refused if it is
    // still empty, rather than discovered by a courier at the right road.
    if (flat.trim().length < 2) {
      setError("Please enter your house or flat number and building name.");
      document.getElementById("addressFlat")?.focus();
      return;
    }
    if (area.trim().length < 3) {
      setError("Please enter your area, street or locality.");
      document.getElementById("addressArea")?.focus();
      return;
    }

    const form = new FormData(event.currentTarget);
    const details = {
      customerName: String(form.get("customerName") ?? "").trim(),
      customerEmail: String(form.get("customerEmail") ?? "").trim(),
      customerPhone: String(form.get("customerPhone") ?? "").trim(),
      // Sent as parts, not one line: the courier needs a pin code it can read,
      // and guessing one out of free text is how parcels go to the wrong city.
      shippingAddress: {
        addressLine1: flat.trim(),
        addressLine2: area.trim(),
        ...(landmark.trim() ? { landmark: landmark.trim() } : {}),
        city: String(form.get("city") ?? "").trim(),
        state: String(form.get("state") ?? "").trim(),
        pincode: String(form.get("pincode") ?? "").replace(/\D/g, ""),
        country: "India",
        // Recorded only when the client chose to share it, and only ever shown
        // to the maison — it is how a courier finds a house with no number.
        ...(geo ? { geo } : {})
      },
      notes: String(form.get("notes") ?? "").trim() || undefined,
      giftWrapped,
      couponCode: couponCode && !couponState.error ? couponCode : undefined
    };

    const orderItems = payableLines.map(toOrderItem);

    setIsPlacing(true);

    try {
      if (method === "COD") {
        await submitOrder({ ...details, paymentMethod: "COD", items: orderItems });
        return;
      }

      const scriptReady = await loadRazorpay();
      if (!scriptReady) {
        setError("Could not load the secure payment window. Please try again.");
        setIsPlacing(false);
        return;
      }

      const res = await fetch("/api/checkout/razorpay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // The details go up with the basket so the maison can complete the
        // order from Razorpay's webhook if this browser never comes back.
        body: JSON.stringify({ ...details, items: orderItems })
      });
      const order = (await res.json()) as {
        razorpayOrderId?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        error?: string;
      };

      if (!res.ok || !order.razorpayOrderId || !order.keyId) {
        setError(order.error ?? "We could not open the payment window.");
        setIsPlacing(false);
        return;
      }

      const checkout = new window.Razorpay!({
        key: order.keyId,
        order_id: order.razorpayOrderId,
        amount: order.amount,
        currency: order.currency ?? "INR",
        name: "AL-KAIF",
        description: "Fine Jewellery & Perfumes",
        prefill: {
          name: details.customerName,
          email: details.customerEmail,
          contact: details.customerPhone
        },
        theme: { color: "#c5a059" },
        // Razorpay closes its own window before calling this, so the page must
        // come back out of its submitting state or the client is left stuck.
        modal: {
          ondismiss: () => {
            setIsPlacing(false);
            setError("Payment was cancelled. Your bag is untouched.");
          }
        },
        handler: async (response: Record<string, string>) => {
          await submitOrder({
            ...details,
            paymentMethod: "Razorpay",
            items: orderItems,
            payment: {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature
            }
          });
        }
      });

      checkout.open();
    } catch {
      setError("Something interrupted the order. Please try again.");
      setIsPlacing(false);
    }
  }

  async function submitOrder(payload: Record<string, unknown>) {
    const res = await fetch("/api/checkout/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = (await res.json()) as { orderNumber?: string; error?: string };

    if (!res.ok) {
      setError(data.error ?? "The order could not be completed.");
      setIsPlacing(false);
      return;
    }

    window.localStorage.removeItem(CART_KEY);
    window.dispatchEvent(new Event("al-kaif-cart-updated"));
    // Straight to the order itself, which doubles as the receipt — a banner on
    // a list is a thin thing to land on after parting with money.
    router.replace(
      data.orderNumber ? `/orders/${data.orderNumber}?placed=1` : "/orders"
    );
    router.refresh();
  }

  if (!cartReady || isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin text-gold" />
      </div>
    );
  }

  if (payableLines.length === 0) {
    return (
      <div className="mx-auto max-w-xl border border-graphite bg-onyx p-10 text-center">
        <p className="font-serif text-3xl text-porcelain">Your bag is empty</p>
        <p className="mt-4 text-sm leading-7 text-porcelain/70">
          Once you have chosen a piece, checkout will open here.
        </p>
        <Link
          className="mt-8 inline-flex min-h-12 items-center border border-gold/70 px-8 py-3 text-[0.7rem] uppercase tracking-luxury text-porcelain transition hover:bg-gold hover:text-obsidian"
          href="/products"
        >
          Explore the collection
        </Link>
      </div>
    );
  }

  return (
    <form className="grid gap-10 lg:grid-cols-[1fr_24rem]" onSubmit={placeOrder}>
      <div className="space-y-12">
        {status === "unauthenticated" ? (
          <div className="flex flex-wrap items-center justify-between gap-4 border border-gold/30 bg-gold/5 px-5 py-4">
            <p className="text-sm text-porcelain/80">
              Sign in to keep this order in your archive.
            </p>
            <Link
              className="text-[0.65rem] uppercase tracking-luxury text-gold-light underline-offset-4 hover:underline"
              href="/login?next=/checkout"
            >
              Sign in
            </Link>
          </div>
        ) : null}

        <section>
          <StepHeading step="01" title="Contact" />
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="customerName">
                Full name
              </label>
              <input
                autoComplete="name"
                className={fieldClass}
                defaultValue={user?.name ?? ""}
                id="customerName"
                name="customerName"
                placeholder="Your name"
                required
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="customerPhone">
                Mobile number
              </label>
              <input
                autoComplete="tel"
                className={fieldClass}
                defaultValue={user?.phone ?? ""}
                id="customerPhone"
                name="customerPhone"
                placeholder="+91"
                required
                type="tel"
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="customerEmail">
                Email address
              </label>
              <input
                autoComplete="email"
                className={fieldClass}
                defaultValue={user?.email ?? ""}
                id="customerEmail"
                name="customerEmail"
                placeholder="you@example.com"
                required
                type="email"
              />
            </div>
          </div>
        </section>

        <section>
          <StepHeading step="02" title="Delivery" />
          {/* A convenience, never a requirement. Everything below stays typed
              by hand, and a client who declines loses nothing. */}
          <UseMyLocation
            className="mb-5"
            onResolved={(location) => {
              // Only the area is filled. The flat is left exactly as the client
              // typed it, because a satellite cannot know it and must not look
              // as though it did.
              if (location.street) setArea(location.street);
              if (location.city) setCity(location.city);
              if (location.state) setAddressState(location.state);
              if (location.pincode) setPincode(location.pincode);
              setGeo({
                latitude: location.latitude,
                longitude: location.longitude,
                accuracy: location.accuracy,
                at: new Date().toISOString()
              });
              document.getElementById("addressFlat")?.focus();
            }}
          />

          <div>
            <label className={labelClass} htmlFor="addressFlat">
              House / Flat no., Building
            </label>
            <input
              autoComplete="address-line1"
              className={fieldClass}
              id="addressFlat"
              name="addressFlat"
              onChange={(event) => setFlat(event.target.value)}
              placeholder="B-18, Rajnigandha Society"
              required
              value={flat}
            />
          </div>

          <div className="mt-5">
            <label className={labelClass} htmlFor="addressArea">
              Area, Street, Locality
            </label>
            <input
              autoComplete="address-line2"
              className={fieldClass}
              id="addressArea"
              name="addressArea"
              onChange={(event) => setArea(event.target.value)}
              placeholder="Shastri Road, Near Station"
              required
              value={area}
            />
          </div>

          <div className="mt-5">
            <label className={labelClass} htmlFor="addressLandmark">
              Landmark <span className="text-mist">(optional)</span>
            </label>
            <input
              className={fieldClass}
              id="addressLandmark"
              name="addressLandmark"
              onChange={(event) => setLandmark(event.target.value)}
              placeholder="Opposite City Hospital"
              value={landmark}
            />
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="city">
                City
              </label>
              <input
                autoComplete="address-level2"
                className={fieldClass}
                id="city"
                name="city"
                onChange={(event) => setCity(event.target.value)}
                placeholder="Vapi"
                required
                value={city}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="state">
                State
              </label>
              <input
                autoComplete="address-level1"
                className={fieldClass}
                id="state"
                name="state"
                onChange={(event) => setAddressState(event.target.value)}
                placeholder="Gujarat"
                required
                value={addressState}
              />
            </div>
          </div>

          {/* Delivery is priced by destination, so the pin code is asked for on
              its own rather than hunted for inside the address. */}
          <div className="mt-5 sm:max-w-56">
            <label className={labelClass} htmlFor="pincode">
              PIN code
            </label>
            <input
              autoComplete="postal-code"
              className={fieldClass}
              id="pincode"
              inputMode="numeric"
              maxLength={6}
              name="pincode"
              onChange={(event) =>
                setPincode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="396191"
              required
              value={pincode}
            />
            <p className="mt-2 text-[0.68rem] leading-5 text-mist">
              {quoting
                ? "Checking delivery to this pin code…"
                : quote?.source === "courier"
                  ? `Delivered by ${quote.courier ?? "our courier"}.`
                  : pincode.length === 6
                    ? "Enter your pin code for an exact delivery charge."
                    : "Six digits."}
            </p>
          </div>

          <div className="mt-5">
            <label className={labelClass} htmlFor="notes">
              Notes for the atelier <span className="text-mist">(optional)</span>
            </label>
            <input
              className={fieldClass}
              id="notes"
              name="notes"
              placeholder="Engraving, sizing, delivery timing"
            />
          </div>

          <button
            aria-pressed={giftWrapped}
            className={`mt-5 flex w-full items-center gap-4 border px-5 py-4 text-left transition ${
              giftWrapped
                ? "border-gold bg-gold/10"
                : "border-graphite hover:border-gold/50"
            }`}
            onClick={() => setGiftWrapped((current) => !current)}
            type="button"
          >
            <Gift
              aria-hidden="true"
              className={`h-5 w-5 ${giftWrapped ? "text-gold" : "text-mist"}`}
              strokeWidth={1.4}
            />
            <span className="flex-1">
              <span className="block text-sm text-porcelain">
                Signature velvet box &amp; wax seal
              </span>
              <span className="mt-1 block text-xs text-mist">
                Complimentary gift presentation
              </span>
            </span>
            <span className="text-[0.62rem] uppercase tracking-luxury text-gold-light">
              {giftWrapped ? "Added" : "Add"}
            </span>
          </button>
        </section>

        <section>
          <StepHeading step="03" title="Payment" />
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                {
                  value: "Razorpay" as const,
                  title: "Pay securely now",
                  copy: "Card, UPI, netbanking or wallet",
                  icon: ShieldCheck
                },
                {
                  value: "COD" as const,
                  title: "Cash on delivery",
                  copy: "Settle when the piece arrives",
                  icon: Truck
                }
              ]
            ).map((option) => {
              const Icon = option.icon;
              const isActive = method === option.value;

              return (
                <button
                  aria-pressed={isActive}
                  className={`border px-5 py-5 text-left transition ${
                    isActive
                      ? "border-gold bg-gold/10"
                      : "border-graphite hover:border-gold/50"
                  }`}
                  key={option.value}
                  onClick={() => setMethod(option.value)}
                  type="button"
                >
                  <Icon
                    aria-hidden="true"
                    className={`h-5 w-5 ${isActive ? "text-gold" : "text-mist"}`}
                    strokeWidth={1.4}
                  />
                  <span className="mt-3 block text-sm text-porcelain">
                    {option.title}
                  </span>
                  <span className="mt-1 block text-xs text-mist">
                    {option.copy}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <aside className="lg:sticky lg:top-28 lg:h-fit">
        <div className="border border-graphite bg-onyx">
          <h2 className="border-b border-graphite px-6 py-5 font-serif text-xl text-porcelain">
            Order Summary
          </h2>

          <ul className="divide-y divide-graphite">
            {payableLines.map((line) => (
              <li
                className="flex gap-4 px-6 py-4"
                key={`${line.product.id}-${line.size ?? ""}`}
              >
                <div className="relative h-16 w-16 shrink-0 overflow-hidden border border-graphite bg-obsidian">
                  {line.product.image ? (
                    <Image
                      alt=""
                      className="object-cover"
                      fill
                      sizes="64px"
                      src={line.product.image}
                    />
                  ) : null}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-porcelain">
                    {line.product.name}
                  </p>
                  {line.bundle ? (
                    <ul className="mt-1 space-y-0.5 text-xs text-mist">
                      {line.bundle.map((piece, index) => (
                        <li className="truncate" key={index}>
                          {piece.name}
                          {piece.size ? ` · ${piece.size}` : ""}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <p className="mt-1 text-xs text-mist">
                    Qty {line.quantity}
                    {line.size ? ` · ${line.size}` : ""}
                    {line.product.offer?.type === "bogo" ? ` · +${line.quantity} free` : ""}
                  </p>
                </div>

                <div className="text-right">
                  {line.worth !== undefined ? (
                    <>
                      <p className="text-xs text-porcelain/50 line-through">
                        {inr(line.worth)}
                      </p>
                      <p className="text-sm text-porcelain">{inr(line.lineTotal)}</p>
                      <p className="mt-0.5 text-[0.65rem] uppercase tracking-wider text-gold-light">
                        Combo price
                      </p>
                      <p className="text-[0.65rem] text-gold-light">
                        You save {inr(line.worth - line.lineTotal)}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-porcelain/80">{inr(line.lineTotal)}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <div className="border-t border-graphite px-6 py-5">
            <label className="text-[0.62rem] uppercase tracking-luxury text-gold-light" htmlFor="coupon">
              Coupon code
            </label>
            <div className="mt-2 flex gap-2">
              <input
                autoComplete="off"
                className="min-w-0 flex-1 border border-graphite bg-transparent px-3 py-2 text-sm uppercase text-porcelain outline-none transition focus:border-gold"
                id="coupon"
                onChange={(event) => setCouponInput(event.target.value.toUpperCase().replace(/\s+/g, ""))}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    setCouponCode(couponInput.trim());
                  }
                }}
                placeholder="Enter code"
                value={couponInput}
              />
              {couponCode ? (
                <button
                  className="border border-graphite px-4 text-xs uppercase tracking-luxury text-mist hover:text-porcelain"
                  onClick={() => {
                    setCouponCode("");
                    setCouponInput("");
                    setCouponState({ discountINR: 0, error: null, checking: false });
                  }}
                  type="button"
                >
                  Remove
                </button>
              ) : (
                <button
                  className="border border-gold px-4 text-xs uppercase tracking-luxury text-gold-light hover:bg-gold hover:text-black disabled:opacity-40"
                  disabled={!couponInput.trim()}
                  onClick={() => setCouponCode(couponInput.trim())}
                  type="button"
                >
                  Apply
                </button>
              )}
            </div>
            {couponCode ? (
              <p
                className={`mt-2 text-xs ${couponState.error ? "text-red-300" : "text-gold-light"}`}
                role="status"
              >
                {couponState.checking
                  ? "Checking…"
                  : couponState.error
                    ? couponState.error
                    : couponDiscount > 0
                      ? `${couponCode} applied — you save ${inr(couponDiscount)}`
                      : null}
              </p>
            ) : null}
          </div>

          <dl className="space-y-3 border-t border-graphite px-6 py-5 text-sm">
            {summary.comboSavings > 0 ? (
              <>
                <div className="flex justify-between text-porcelain/70">
                  <dt>Price without combos</dt>
                  <dd className="line-through">{inr(goods + summary.comboSavings)}</dd>
                </div>
                <div className="flex justify-between text-gold-light">
                  <dt>Combo savings</dt>
                  <dd>− {inr(summary.comboSavings)}</dd>
                </div>
              </>
            ) : null}
            <div className="flex justify-between text-porcelain/70">
              <dt>{summary.comboSavings > 0 ? "Your price" : "Subtotal"}</dt>
              <dd>{inr(goods)}</dd>
            </div>
            <div className="flex justify-between text-porcelain/70">
              <dt>GST ({Math.round(GST_RATE * 100)}%, included)</dt>
              <dd>{inr(tax)}</dd>
            </div>
            <div className="flex justify-between text-porcelain/70">
              <dt>
                Shipping
                {quote?.source === "courier" && quote.courier ? (
                  <span className="ml-2 text-xs text-mist">{quote.courier}</span>
                ) : null}
              </dt>
              <dd className={quote && shipping === 0 ? "text-gold-light" : undefined}>
                {quoting
                  ? "Checking…"
                  : !quote
                    ? (
                      <span className="text-xs text-mist">Enter your PIN code</span>
                    )
                    : shipping === 0
                      ? "Complimentary"
                      : inr(shipping)}
              </dd>
            </div>
            {couponDiscount > 0 ? (
              <div className="flex justify-between text-gold-light">
                <dt>Coupon {couponCode}</dt>
                <dd>− {inr(couponDiscount)}</dd>
              </div>
            ) : null}
            {codFee > 0 ? (
              <div className="flex justify-between text-porcelain/70">
                <dt>Cash on delivery charge</dt>
                <dd>{inr(codFee)}</dd>
              </div>
            ) : null}
            {quote && quote.freeAboveINR > 0 && goods < quote.freeAboveINR ? (
              <p className="text-xs text-gold-light">
                Add {inr(quote.freeAboveINR - goods)} more for free delivery.
              </p>
            ) : null}
            <div className="flex items-baseline justify-between border-t border-graphite pt-4">
              <dt className="text-[0.62rem] uppercase tracking-luxury text-gold-light">
                Total
              </dt>
              <dd className="font-serif text-3xl text-porcelain">
                {quote ? inr(total) : inr(goods - couponDiscount)}
                {!quote ? (
                  <span className="ml-2 align-middle text-xs text-mist">
                    + delivery
                  </span>
                ) : null}
              </dd>
            </div>
          </dl>

          {summary.hasSoldOut ? (
            <p className="mx-6 mb-5 border border-gold/30 bg-gold/5 px-4 py-3 text-xs text-gold-light">
              A sold-out piece in your bag has been left out of this order.
            </p>
          ) : null}

          {error ? (
            <p
              className="mx-6 mb-5 border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <div className="px-6 pb-6">
            <button
              className="inline-flex min-h-14 w-full items-center justify-center gap-3 bg-gold px-6 text-[0.7rem] uppercase tracking-luxury text-obsidian transition hover:bg-gold-light disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isPlacing || !quote}
              type="submit"
            >
              {isPlacing ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : (
                <Lock aria-hidden="true" className="h-4 w-4" strokeWidth={1.6} />
              )}
              {!quote
                ? "Enter your PIN code"
                : method === "COD"
                  ? "Place order"
                  : `Pay ${inr(total)}`}
            </button>

            <p className="mt-4 flex items-center justify-center gap-2 text-[0.62rem] uppercase tracking-luxury text-mist">
              <BadgeCheck aria-hidden="true" className="h-3.5 w-3.5" />
              Hallmarked &amp; insured despatch
            </p>
          </div>
        </div>
      </aside>
    </form>
  );
}
