import React, { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { apiJson } from '../api';
import { Combo, Coupon } from '../types';

/**
 * "What will the customer actually pay for this piece?"
 *
 * The rules are the server's (backend/src/lib/offers.ts, combos.ts and
 * coupons.ts), repeated here only to explain them. Checkout always works the
 * price out again on the server, so this box can never change what is charged.
 */

type Offer = { id: string; category: string; tier: 'all' | 'classic' | 'standard' | 'premium'; type: 'percent' | 'bogo'; value: number; active: boolean };
type Rules = { offers: Offer[]; combos: Combo[]; coupons: Coupon[] };

// Read once per visit to the panel; pages that change these rules reload the panel's data anyway.
let cached: Promise<Rules> | null = null;
const loadRules = () =>
  (cached ??= Promise.all([
    apiJson<Offer[]>('/api/settings/offers').catch(() => []),
    apiJson<Combo[]>('/api/combos/admin').catch(() => []),
    apiJson<Coupon[]>('/api/admin/coupons').catch(() => []),
  ]).then(([offers, combos, coupons]) => ({ offers, combos, coupons })));

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

function offerFor(offers: Offer[], subcategory: string | undefined, tier: 'classic' | 'standard' | 'premium') {
  const matching = offers.filter(o => o.active && o.category === subcategory && (o.tier === 'all' || o.tier === tier));
  return matching.find(o => o.tier === tier) ?? matching[0] ?? null;
}

export const PriceCheck: React.FC<{
  productId?: string;
  priceINR: number;
  mrpINR: number | null | undefined;
  category: string;
  subcategory?: string;
  /** Shown instead of the id, e.g. "Rings". */
  subcategoryName?: string;
  tier: 'Classic' | 'Standard' | 'Premium';
}> = ({ productId, priceINR, mrpINR, category, subcategory, subcategoryName, tier }) => {
  const [rules, setRules] = useState<Rules | null>(null);
  useEffect(() => { loadRules().then(setRules); }, []);

  if (!priceINR || priceINR <= 0) return null;

  const offer = rules ? offerFor(rules.offers, subcategory, tier.toLowerCase() as any) : null;
  const offerPrice = offer?.type === 'percent' ? Math.max(1, Math.round((priceINR * (100 - offer.value)) / 100)) : null;
  const paysAlone = offerPrice ?? priceINR;

  const combos = (rules?.combos ?? []).filter(k =>
    k.active &&
    ((productId && k.productIds.includes(productId)) ||
      k.categories.some(id => norm(id) !== '' && (norm(id) === norm(subcategory) || norm(id) === norm(category))))
  );

  const now = Date.now();
  const coupons = (rules?.coupons ?? []).filter(c =>
    c.active &&
    (!c.startsAt || Date.parse(c.startsAt) <= now) &&
    (!c.expiresAt || Date.parse(c.expiresAt) > now) &&
    (c.totalLimit === null || c.usedCount < c.totalLimit)
  );
  const couponWorks = (c: Coupon) => !offer || c.combineOffers;

  const line = 'flex items-baseline justify-between gap-3';

  return (
    <div className="border border-[#EAE5D9] rounded-xs bg-[#FBF9F5] p-3 space-y-2">
      <p className="flex items-center gap-2 text-[#996515] uppercase tracking-wider">
        <Calculator className="w-4 h-4" /> Price check
        <span className="normal-case tracking-normal text-[10px] text-[#6B7280]">what a customer pays today</span>
      </p>

      {!rules ? (
        <p className="text-[11px] text-[#6B7280]">Checking offers, combos and coupons…</p>
      ) : (
        <div className="space-y-1.5 text-[11px] text-[#18181B]">
          {mrpINR && mrpINR > priceINR && (
            <p className={line}><span className="text-[#6B7280]">MRP (struck through)</span><span className="line-through text-[#6B7280]">{rupees(mrpINR)}</span></p>
          )}
          <p className={line}><span className="text-[#6B7280]">Selling price · {tier}</span><span>{rupees(priceINR)}</span></p>

          {offer ? (
            offer.type === 'percent' ? (
              <p className={line}><span className="text-emerald-700">Offer on: {offer.value}% off</span><span className="text-emerald-700">− {rupees(priceINR - paysAlone)}</span></p>
            ) : (
              <p className="text-emerald-700">Offer on: Buy 1 Get 1 Free. Two of this piece for {rupees(priceINR)}.</p>
            )
          ) : (
            <p className="text-[#6B7280]">No offer on {subcategoryName || subcategory || 'this category'} ({tier}).</p>
          )}

          <p className={`${line} pt-1.5 border-t border-[#EAE5D9] font-semibold`}>
            <span>Pays for one, bought alone</span><span className="text-[#996515] text-sm">{rupees(paysAlone)}</span>
          </p>

          <div className="pt-1.5 border-t border-[#EAE5D9] space-y-1">
            {combos.length > 0 ? (
              <p>
                <span className="text-[#6B7280]">Can be picked in: </span>
                {combos.map(k => `${k.name} (any ${k.pieces} for ${rupees(k.priceINR)})`).join(' · ')}
                <span className="block text-[10px] text-[#6B7280]">Inside a combo, the offer above does not apply.</span>
              </p>
            ) : (
              <p className="text-[#6B7280]">Not in any running combo.</p>
            )}

            {coupons.length > 0 ? (
              <p>
                <span className="text-[#6B7280]">Coupons: </span>
                {coupons.map(c => (
                  <span key={c.id} className={`inline-block mr-2 ${couponWorks(c) ? '' : 'line-through text-[#9CA3AF]'}`}>
                    {c.code} ({c.kind === 'percent' ? `${c.value}%` : rupees(c.value)} off
                    {c.minCartINR > 0 ? `, bag ${rupees(c.minCartINR)}+` : ''})
                  </span>
                ))}
                {coupons.some(c => !couponWorks(c)) && (
                  <span className="block text-[10px] text-[#6B7280]">Struck out: does not work on pieces already on offer.</span>
                )}
              </p>
            ) : (
              <p className="text-[#6B7280]">No coupon running.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
