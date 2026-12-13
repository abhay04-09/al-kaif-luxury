/**
 * Order statuses, in the order a parcel moves through them.
 *
 *   Unfulfilled     a new order, not packed yet
 *   Fulfilled       packed, label ready
 *   Pickup Pending  booked with the courier (has an AWB), not collected yet
 *   In Transit      collected by the courier, on its way (out for delivery too)
 *   Delivered
 *   Cancelled       stock goes back on the shelf at once
 *   RTO             coming back to the shop; stock returns only when the shop
 *                   marks the parcel as received
 *
 * Orders written before December 2026 carry the old names. They are read as
 * the new ones (OLD_TO_NEW) until migration 026 renames them in the database.
 */
export const ORDER_STATUSES = [
  'Unfulfilled',
  'Fulfilled',
  'Pickup Pending',
  'In Transit',
  'Delivered',
  'Cancelled',
  'RTO',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

const OLD_TO_NEW: Record<string, OrderStatus> = {
  Placed: 'Unfulfilled',
  Accepted: 'Unfulfilled',
  'In Process': 'Unfulfilled',
  Shipped: 'Pickup Pending',
  'Out for Delivery': 'In Transit',
};

export function normaliseStatus(status: unknown): OrderStatus {
  const text = String(status ?? '');
  if ((ORDER_STATUSES as readonly string[]).includes(text)) return text as OrderStatus;
  return OLD_TO_NEW[text] ?? 'Unfulfilled';
}

/** Statuses (old names included) of an order that has not left the shop yet. */
export const NOT_YET_SHIPPED = ['Unfulfilled', 'Fulfilled', 'Placed', 'Accepted', 'In Process'];

/** Where along the way a status is; Cancelled and RTO are off the road. */
export function progressOf(status: unknown): number {
  const s = normaliseStatus(status);
  return ['Unfulfilled', 'Fulfilled', 'Pickup Pending', 'In Transit', 'Delivered'].indexOf(s);
}

/**
 * The status a courier's own scan implies, if it implies one.
 *
 * "Undelivered" and "not delivered" are courier language for a failed attempt
 * and must not read as delivered. A return to origin is RTO.
 */
export function statusFromCourier(scan: string | null | undefined): OrderStatus | null {
  const text = String(scan ?? '').toLowerCase();
  if (/\brto\b|return to origin|returned to origin|rto[- ]/.test(text)) return 'RTO';
  if (/\bdelivered\b/.test(text) && !/\b(un|not |non[- ]?)delivered\b/.test(text)) return 'Delivered';
  if (/out for delivery|in[- ]transit|picked|dispatched|shipped|reached|arrived|connected|forwarded/.test(text)) {
    return 'In Transit';
  }
  return null;
}
