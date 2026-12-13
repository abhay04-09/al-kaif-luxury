import type { Env } from '../env';
import { getDb, rowToProduct } from './db';
import { getPriceTierSettings, priceTierOf, TIER_IDS } from './settings';
import { quoteShipping } from './shipping';
import { getOffers, offerFor, percentOff } from './offers';
import { allocate, inPool, rowToCombo } from './combos';
import type { Combo } from './combos';
import { CartError } from './http';
import { applyCoupon, findCoupon } from './coupons';
import type { LineKind } from './coupons';

// ---------------------------------------------------------------- orders

export interface IncomingItem {
  productId: string;
  quantity: number;
  selectedMetal?: string;
  selectedSize?: string;
  /** Present when this line is a combo: the pieces the client chose for it. */
  comboId?: string;
  picks?: { productId: string; size?: string }[];
}

/**
 * GST already contained in every catalogue price.
 *
 * 3% is the rate for jewellery (HSN 7117). Perfume (HSN 3303) is taxed at 18%.
 * Every price is tax-inclusive, so the rate decides how much of the price is
 * tax, not what the client pays.
 */
export const GST_RATE = 0.03;
export const PERFUME_GST_RATE = 0.18;

export function gstRateFor(category: string | null | undefined): number {
  return category === 'perfumes' ? PERFUME_GST_RATE : GST_RATE;
}

/** The GST contained in a tax-inclusive amount. */
export function taxInside(amountINR: number, rate: number): number {
  return amountINR - Math.round(amountINR / (1 + rate));
}

/**
 * Backs GST out of a tax-inclusive total.
 *
 * Catalogue prices already include it, so the listed sum is what the client
 * pays — adding 3% on top would overcharge every order.
 */
export function splitTax(totalINR: number) {
  const taxINR = taxInside(totalINR, GST_RATE);
  return { subtotalINR: totalINR - taxINR, taxINR };
}

export interface PriceOptions {
  /** A coupon code typed at the cart. Checked and applied here. */
  couponCode?: string | null;
  /** Who is buying: per-customer coupon limits need it. */
  userId?: string | null;
}

export async function priceItems(env: Env, items: IncomingItem[], options: PriceOptions = {}) {
  if (!Array.isArray(items) || items.length === 0) throw new CartError('Cart is empty');
  const db = getDb(env);

  const bundles = items.filter(i => i && i.comboId);
  const singles = items.filter(i => i && !i.comboId);

  // Every piece named anywhere in the bag, whether on its own or inside a combo.
  const ids = new Set<string>(singles.map(i => String(i.productId)));
  for (const bundle of bundles) {
    for (const pick of Array.isArray(bundle.picks) ? bundle.picks : []) {
      ids.add(String(pick?.productId));
    }
  }
  const { data: rows, error } = await db.from('products').select('*').in('id', [...ids]);
  if (error) throw new Error(error.message);
  const byId = new Map((rows ?? []).map(r => [r.id, rowToProduct(r)]));

  const combos = new Map<string, Combo>();
  if (bundles.length > 0) {
    const { data: comboRows, error: comboErr } = await db
      .from('combos')
      .select('*')
      .in('id', [...new Set(bundles.map(b => String(b.comboId)))]);
    if (comboErr) throw new Error(comboErr.message);
    for (const row of comboRows ?? []) combos.set(row.id, rowToCombo(row));
  }

  /** How many of each piece the whole bag asks for, singles and combos together. */
  const demand = new Map<string, number>();
  const want = (id: string, n: number) => demand.set(id, (demand.get(id) ?? 0) + n);

  const available = (product: ReturnType<typeof rowToProduct> | undefined, id: string) => {
    if (!product) throw new CartError(`Product not found: ${id}`);
    // A piece can sell out or be archived while it sits in someone's bag.
    if (product.archived) throw new CartError(`No longer available: ${product.name}`);
    if (!product.inStock) throw new CartError(`Out of stock: ${product.name}`);
    return product;
  };

  const lines: {
    kind: LineKind;
    product: ReturnType<typeof rowToProduct>;
    quantity: number;
    selectedMetal?: string;
    selectedSize?: string;
  }[] = [];

  // Category offers apply to pieces bought on their own, never inside a combo.
  const offers = singles.length > 0 ? await getOffers(env) : [];
  const tiers = offers.length > 0 ? await getPriceTierSettings(env) : null;

  for (const i of singles) {
    const product = available(byId.get(i.productId), i.productId);
    const quantity = Math.max(1, Math.min(50, Math.floor(Number(i.quantity) || 1)));
    const tier = tiers ? TIER_IDS[priceTierOf(product.priceINR, tiers)] : null;
    const offer = tier
      ? offerFor(offers, product.subcategory, tier as 'classic' | 'standard' | 'premium')
      : null;
    const kind: LineKind = offer ? 'offer' : 'plain';
    const line = { kind, quantity, selectedMetal: i.selectedMetal, selectedSize: i.selectedSize };
    if (offer?.type === 'percent') {
      want(product.id, quantity);
      lines.push({
        ...line,
        product: {
          ...product,
          name: `${product.name} (${offer.value}% OFF)`,
          priceINR: percentOff(product.priceINR, offer.value),
          priceUSD: product.priceUSD ? percentOff(product.priceUSD, offer.value) : product.priceUSD,
        },
      });
    } else if (offer?.type === 'bogo') {
      // Each one bought brings another of the same piece, so twice as many
      // leave the shelf. The free ones are their own line, at nothing.
      want(product.id, quantity * 2);
      lines.push({ ...line, product });
      lines.push({
        ...line,
        product: {
          ...product,
          name: `${product.name} (Free - Buy 1 Get 1)`,
          priceINR: 0,
          priceUSD: 0,
        },
      });
    } else {
      want(product.id, quantity);
      lines.push({ ...line, product });
    }
  }

  for (const bundle of bundles) {
    const combo = combos.get(String(bundle.comboId));
    if (!combo || !combo.active) {
      throw new CartError('A combo in your bag is no longer on offer. Please remove it.');
    }
    const picks = Array.isArray(bundle.picks) ? bundle.picks : [];
    if (picks.length !== combo.pieces) {
      throw new CartError(`Choose exactly ${combo.pieces} pieces for ${combo.name}`);
    }
    const chosen = picks.map(p => available(byId.get(String(p?.productId)), String(p?.productId)));
    if (new Set(chosen.map(p => p.id)).size !== chosen.length) {
      throw new CartError(`Each piece in ${combo.name} must be different`);
    }
    for (const product of chosen) {
      if (!inPool(combo, product)) {
        throw new CartError(`${product.name} is not part of ${combo.name}`);
      }
    }

    // The same combo can be bought more than once; each one is its own set of
    // pieces, priced on its own.
    const copies = Math.max(1, Math.min(10, Math.floor(Number(bundle.quantity) || 1)));
    const prices = allocate(combo.priceINR, chosen.map(p => p.priceINR));
    const weightsUSD = chosen.map(p => p.priceUSD ?? 0);
    const usdTotal = weightsUSD.reduce((a, b) => a + b, 0);
    const usdShare = allocate(Math.round(usdTotal), weightsUSD);

    for (let copy = 0; copy < copies; copy++) {
      chosen.forEach((product, index) => {
        want(product.id, 1);
        lines.push({
          kind: 'combo',
          // Recorded at its share of the combo price, and named for the combo,
          // so the order, the packing slip and the email all say what it was.
          product: {
            ...product,
            name: `${product.name} (${combo.name})`,
            priceINR: prices[index],
            priceUSD: usdShare[index],
          },
          quantity: 1,
          selectedSize: picks[index]?.size ? String(picks[index].size) : undefined,
        });
      });
    }
  }

  // A counted piece cannot be sold beyond what is on the shelf. Pieces that
  // are not counted keep the old behaviour and rely on inStock alone. Checked
  // against the whole bag, so a piece on its own and again in a combo cannot
  // together exceed what exists.
  for (const [id, asked] of demand) {
    const product = byId.get(id)!;
    if (product.stockQuantity !== null && product.stockQuantity !== undefined) {
      if (product.stockQuantity < asked) {
        throw new CartError(
          product.stockQuantity === 0
            ? `Out of stock: ${product.name}`
            : `Only ${product.stockQuantity} left of ${product.name}`
        );
      }
    }
  }

  // A coupon comes off last, after offers and combos have set each line's price.
  if (options.couponCode && String(options.couponCode).trim()) {
    const coupon = await findCoupon(env, String(options.couponCode), options.userId ?? null);
    const { lines: discounted, discountINR } = applyCoupon(lines, coupon);
    return {
      ...totalsOf(discounted),
      coupon: { id: coupon.id, code: coupon.code, discountINR } as AppliedCoupon | null,
    };
  }
  return { ...totalsOf(lines), coupon: null as AppliedCoupon | null };
}

export type AppliedCoupon = { id: string; code: string; discountINR: number };

type Line = {
  product: { priceINR: number; priceUSD?: number | null; category?: string | null };
  quantity: number;
};

/**
 * The money for a set of priced lines. Tax is worked out line by line, at each
 * piece's own rate, so a perfume in a bag of jewellery is taxed as a perfume.
 */
export function totalsOf<T extends Line>(lines: T[]) {
  let subtotalINR = 0;
  let subtotalUSD = 0;
  let taxINR = 0;
  for (const line of lines) {
    const amount = line.product.priceINR * line.quantity;
    subtotalINR += amount;
    subtotalUSD += (line.product.priceUSD ?? 0) * line.quantity;
    taxINR += taxInside(amount, gstRateFor(line.product.category));
  }

  return {
    lines,
    // The taxable value: what the maison earns, once GST is set aside.
    subtotalINR: subtotalINR - taxINR,
    taxINR,
    totalINR: subtotalINR,
    totalUSD: subtotalUSD,
  };
}

/** Pulls the pin code out of whichever shape the address arrived in. */
export function pincodeOf(address: unknown): string | null {
  if (!address) return null;
  if (typeof address === 'object') {
    const value = String((address as Record<string, unknown>).pincode ?? '').replace(/\D/g, '');
    if (/^\d{6}$/.test(value)) return value;
  }
  // Older checkouts sent one line of text the client typed.
  const found = String(address).match(/\b(\d{6})\b/);
  return found ? found[1] : null;
}

/**
 * The goods, plus what it costs to get them there.
 *
 * Delivery is priced here, on the server, and never taken from the browser —
 * a shipping charge the client can edit is a shipping charge the client will
 * set to zero.
 */
export async function priceOrder(
  env: Env,
  items: IncomingItem[],
  options: { address?: unknown; pincode?: string | null; cod: boolean } & PriceOptions
) {
  const priced = await priceItems(env, items, options);
  const pieces = priced.lines.reduce((n, l) => n + l.quantity, 0);

  const quote = await quoteShipping(env, {
    pincode: options.pincode ?? pincodeOf(options.address),
    cod: options.cod,
    goodsINR: priced.totalINR,
    pieces,
  });

  return {
    ...priced,
    shippingINR: quote.shippingINR,
    codFeeINR: quote.codFeeINR,
    shippingSource: quote.source,
    courier: quote.courier,
    /** What the client actually pays. */
    grandTotalINR: priced.totalINR + quote.shippingINR + quote.codFeeINR,
  };
}
