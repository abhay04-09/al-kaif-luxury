/**
 * The shop's order statuses, in the words a customer reads.
 *
 * The panel uses the shop's own words (Unfulfilled, Pickup Pending…); a
 * customer is told the same thing plainly. Older orders still carrying the
 * names used before December 2026 are read as their nearest new status.
 */
const OLD_NAMES: Record<string, string> = {
  placed: "Unfulfilled",
  accepted: "Unfulfilled",
  "in process": "Unfulfilled",
  "in artisan crafting": "Unfulfilled",
  "quality assured": "Fulfilled",
  shipped: "Pickup Pending",
  "shipped via express": "Pickup Pending",
  "out for delivery": "In Transit"
};

export function normaliseStatus(status: string | null | undefined): string {
  const s = (status ?? "").trim();
  return OLD_NAMES[s.toLowerCase()] ?? s;
}

const CUSTOMER_WORDS: Record<string, string> = {
  Unfulfilled: "Order placed",
  Fulfilled: "Packed",
  "Pickup Pending": "Ready to ship",
  "In Transit": "Shipped",
  Delivered: "Delivered",
  Cancelled: "Cancelled",
  RTO: "Returning to us"
};

export function statusLabel(status: string | null | undefined): string {
  const s = normaliseStatus(status);
  return CUSTOMER_WORDS[s] ?? s;
}

/** The steps of the progress track, in order. */
export const JOURNEY = ["Unfulfilled", "Fulfilled", "Pickup Pending", "In Transit", "Delivered"];
