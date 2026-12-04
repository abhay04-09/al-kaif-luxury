import type { Env } from '../env';
import { getDb } from './db';

/**
 * Category offers: a percentage off, or buy one get one of the same piece.
 *
 * Kept in the existing `settings` table under the key "offers", so no table or
 * column had to be added. An offer names a sub-category and, optionally, one
 * price band inside it. Combos are priced on their own and never take an offer.
 */
export type OfferTier = 'all' | 'classic' | 'standard' | 'premium';

export interface Offer {
  id: string;
  /** Sub-category id, e.g. "rings". */
  category: string;
  tier: OfferTier;
  type: 'percent' | 'bogo';
  /** The percentage off; 0 for buy one get one. */
  value: number;
  active: boolean;
}

const TIERS: OfferTier[] = ['all', 'classic', 'standard', 'premium'];

/** Checks a list sent by the panel. Returns the clean list, or throws a sentence the shop can act on. */
export function cleanOffers(input: unknown): Offer[] {
  if (!Array.isArray(input)) throw new Error('Send the list of offers');
  if (input.length > 100) throw new Error('Keep at most 100 offers');

  const taken = new Set<string>();
  return input.map((raw: any, index) => {
    const category = String(raw?.category ?? '').trim();
    if (!category) throw new Error('Every offer needs a category');
    const tier = TIERS.includes(raw?.tier) ? (raw.tier as OfferTier) : 'all';
    const type = raw?.type === 'bogo' ? 'bogo' : raw?.type === 'percent' ? 'percent' : null;
    if (!type) throw new Error('Choose what kind of offer it is');
    const value = type === 'percent' ? Math.round(Number(raw?.value)) : 0;
    if (type === 'percent' && !(value >= 1 && value <= 90)) {
      throw new Error('The percentage must be between 1 and 90');
    }
    const active = raw?.active === true;

    // Two running offers on the same pieces would leave the price to chance.
    if (active) {
      const key = `${category}/${tier}`;
      if (taken.has(key)) {
        throw new Error('Another offer is already on for the same category and class');
      }
      taken.add(key);
    }

    const id = String(raw?.id ?? '').trim().slice(0, 40) || `off-${Date.now()}-${index}`;
    return { id, category, tier, type, value, active };
  });
}

/** The offer a piece takes, if any. One naming its price band beats one for the whole category. */
export function offerFor(
  offers: Offer[],
  subcategory: string | null | undefined,
  tier: Exclude<OfferTier, 'all'>
): Offer | null {
  const matching = offers.filter(
    o => o.active && o.category === subcategory && (o.tier === 'all' || o.tier === tier)
  );
  return matching.find(o => o.tier === tier) ?? matching[0] ?? null;
}

/** The price after a percentage, in whole rupees and never below one. */
export function percentOff(price: number, percent: number): number {
  return Math.max(1, Math.round((price * (100 - percent)) / 100));
}

/** Read on the checkout path, so a missing or unreadable row simply means no offers. */
export async function getOffers(env: Env): Promise<Offer[]> {
  try {
    const { data } = await getDb(env)
      .from('settings')
      .select('value')
      .eq('key', 'offers')
      .maybeSingle();
    return data?.value ? cleanOffers(data.value) : [];
  } catch {
    return [];
  }
}

export async function saveOffers(env: Env, input: unknown): Promise<Offer[]> {
  const offers = cleanOffers(input);
  const { error } = await getDb(env)
    .from('settings')
    .upsert({ key: 'offers', value: offers, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  return offers;
}
