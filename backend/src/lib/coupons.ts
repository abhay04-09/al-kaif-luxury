/**
 * Coupon codes.
 *
 * A code is checked and its discount worked out here, on the server, every
 * time a bag is priced: the browser only ever sends the code. The last use of a
 * limited code is settled by the database (place_order), so two people paying
 * in the same second cannot both take it.
 */
import type { Env } from '../env';
import { getDb } from './db';
import { CartError } from './http';

export interface Coupon {
  id: string;
  code: string;
  kind: 'percent' | 'flat';
  value: number;
  maxDiscountINR: number | null;
  minCartINR: number;
  startsAt: string | null;
  expiresAt: string | null;
  totalLimit: number | null;
  perCustomerLimit: number | null;
  usedCount: number;
  combineOffers: boolean;
  combineCombos: boolean;
  active: boolean;
  createdAt?: string;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function rowToCoupon(r: any): Coupon {
  return {
    id: r.id,
    code: r.code,
    kind: r.kind,
    value: Number(r.value),
    maxDiscountINR: num(r.max_discount_inr),
    minCartINR: Number(r.min_cart_inr ?? 0),
    startsAt: r.starts_at ?? null,
    expiresAt: r.expires_at ?? null,
    totalLimit: num(r.total_limit),
    perCustomerLimit: num(r.per_customer_limit),
    usedCount: Number(r.used_count ?? 0),
    combineOffers: r.combine_offers === true,
    combineCombos: r.combine_combos === true,
    active: r.active === true,
    createdAt: r.created_at,
  };
}

/** Codes are typed in any case and with stray spaces; they are matched without either. */
export const normaliseCode = (code: unknown) => String(code ?? '').trim().toUpperCase().replace(/\s+/g, '');

/** The coupon behind a code, if the given customer may use it now. Otherwise a reason. */
export async function findCoupon(env: Env, code: string, userId: string | null): Promise<Coupon> {
  const wanted = normaliseCode(code);
  if (!wanted || wanted.length > 40) throw new CartError('Enter a valid coupon code');
  const db = getDb(env);
  const { data, error } = await db.from('coupons').select('*').ilike('code', wanted).limit(1);
  if (error) throw new Error(error.message);
  const row = data?.[0];
  if (!row || normaliseCode(row.code) !== wanted) throw new CartError(`${wanted} is not a valid coupon code`);
  const coupon = rowToCoupon(row);
  const now = Date.now();

  if (!coupon.active) throw new CartError(`${coupon.code} is not active right now`);
  if (coupon.startsAt && Date.parse(coupon.startsAt) > now) throw new CartError(`${coupon.code} has not started yet`);
  if (coupon.expiresAt && Date.parse(coupon.expiresAt) <= now) throw new CartError(`${coupon.code} has expired`);
  if (coupon.totalLimit !== null && coupon.usedCount >= coupon.totalLimit) {
    throw new CartError(`${coupon.code} has been fully used`);
  }
  if (coupon.perCustomerLimit !== null) {
    if (!userId) throw new CartError(`Sign in to use ${coupon.code}`);
    const { count, error: countErr } = await db
      .from('coupon_redemptions')
      .select('id', { count: 'exact', head: true })
      .eq('coupon_id', coupon.id)
      .eq('user_id', userId);
    if (countErr) throw new Error(countErr.message);
    if ((count ?? 0) >= coupon.perCustomerLimit) {
      throw new CartError(`You have already used ${coupon.code}`);
    }
  }
  return coupon;
}

export type LineKind = 'plain' | 'offer' | 'combo';

type CouponLine = {
  kind: LineKind;
  quantity: number;
  product: { name: string; priceINR: number; priceUSD?: number | null };
};

/**
 * Splits `total` into whole rupees in proportion to `weights`. The rounding
 * remainder goes to the largest shares, so the parts always add up exactly.
 */
export function shareOut(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const raw = weights.map(w => (total * w) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    out[i]++;
    left--;
  }
  return out;
}

/**
 * Takes a coupon's discount off the lines it may apply to.
 *
 * The discount is spread across those lines in proportion to their price, and
 * each line keeps whole-rupee prices (a line is split in two when its share
 * does not divide evenly). So the order, the GST on every line and the invoice
 * all show what was actually paid.
 */
export function applyCoupon<L extends CouponLine>(lines: L[], coupon: Coupon): { lines: L[]; discountINR: number } {
  const goods = lines.reduce((n, l) => n + l.product.priceINR * l.quantity, 0);
  if (goods < coupon.minCartINR) {
    throw new CartError(`${coupon.code} needs a bag of at least ₹${coupon.minCartINR}`);
  }

  const eligible = (l: L) =>
    l.product.priceINR > 0 &&
    (l.kind === 'plain' || (l.kind === 'offer' && coupon.combineOffers) || (l.kind === 'combo' && coupon.combineCombos));
  const targets = lines.map((l, i) => (eligible(l) ? i : -1)).filter(i => i >= 0);
  const base = targets.reduce((n, i) => n + lines[i].product.priceINR * lines[i].quantity, 0);
  if (base <= 0) {
    throw new CartError(`${coupon.code} cannot be used on pieces that are already on offer or in a combo`);
  }

  let discount =
    coupon.kind === 'percent' ? Math.floor((base * coupon.value) / 100) : Math.round(coupon.value);
  if (coupon.maxDiscountINR !== null) discount = Math.min(discount, Math.round(coupon.maxDiscountINR));
  discount = Math.max(0, Math.min(discount, base));
  if (discount === 0) return { lines, discountINR: 0 };

  const shares = shareOut(discount, targets.map(i => lines[i].product.priceINR * lines[i].quantity));
  const out: L[] = [];
  lines.forEach((line, index) => {
    const at = targets.indexOf(index);
    if (at < 0) {
      out.push(line);
      return;
    }
    const total = line.product.priceINR * line.quantity - shares[at];
    const each = Math.floor(total / line.quantity);
    const extra = total - each * line.quantity; // this many pay one rupee more
    const name = `${line.product.name} (Coupon ${coupon.code})`;
    const usd = (p: number) =>
      line.product.priceUSD ? Math.round(((line.product.priceUSD as number) * p) / line.product.priceINR * 100) / 100 : line.product.priceUSD;
    if (line.quantity - extra > 0) {
      out.push({ ...line, quantity: line.quantity - extra, product: { ...line.product, name, priceINR: each, priceUSD: usd(each) } });
    }
    if (extra > 0) {
      out.push({ ...line, quantity: extra, product: { ...line.product, name, priceINR: each + 1, priceUSD: usd(each + 1) } });
    }
  });
  return { lines: out, discountINR: discount };
}
