import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { apiJson } from '../api';
import { Category } from '../types';

type Offer = {
  id: string;
  category: string;
  tier: 'all' | 'classic' | 'standard' | 'premium';
  type: 'percent' | 'bogo';
  value: number;
  active: boolean;
};

const TIER_LABELS: Record<Offer['tier'], string> = {
  all: 'All classes',
  classic: 'Classic only',
  standard: 'Standard only',
  premium: 'Premium only',
};

const input =
  'w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs text-xs focus:border-[#B8860B] focus:outline-none';

/**
 * Category offers: a percentage off, or buy one get one of the same piece,
 * switched on and off by hand. Combo Offers are separate and never take one.
 */
export const OffersPage: React.FC = () => {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  const [category, setCategory] = useState('');
  const [tier, setTier] = useState<Offer['tier']>('all');
  const [type, setType] = useState<Offer['type']>('percent');
  const [value, setValue] = useState('10');

  useEffect(() => {
    Promise.all([apiJson<Offer[]>('/api/settings/offers'), apiJson<Category[]>('/api/categories')])
      .then(([list, cats]) => {
        setOffers(list);
        setCategories(cats);
      })
      // Nothing may be saved over a list that was never read.
      .catch((err: any) => setLoadError(err?.message || 'Could not load the offers'))
      .finally(() => setLoading(false));
  }, []);

  const subcategories = useMemo(
    () => categories.flatMap(top => top.children ?? []),
    [categories]
  );
  const nameOf = (id: string) => subcategories.find(c => c.id === id)?.name ?? id;
  const describe = (offer: Offer) =>
    offer.type === 'bogo' ? 'Buy 1 Get 1 Free' : `${offer.value}% off`;

  const store = async (next: Offer[], message: string) => {
    setSaving(true);
    try {
      setOffers(await apiJson<Offer[]>('/api/settings/offers', { method: 'PUT', body: JSON.stringify(next) }));
      toast.success(message);
      return true;
    } catch (err: any) {
      toast.error(err?.message || 'Could not save the offers');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!category) {
      toast.error('Choose a category');
      return;
    }
    // A new offer starts switched off, so it goes live only when meant to.
    const offer: Offer = {
      id: `off-${Date.now()}`,
      category,
      tier,
      type,
      value: type === 'percent' ? Number(value) : 0,
      active: false,
    };
    if (await store([...offers, offer], 'Offer added. Switch it on when ready.')) setCategory('');
  };

  if (loading) {
    return (
      <div className="flex items-center gap-3 text-[#6B7280] text-sm">
        <Loader2 className="w-4 h-4 animate-spin text-[#B8860B]" /> Loading…
      </div>
    );
  }

  if (loadError) {
    return <p className="text-sm text-red-700">{loadError}</p>;
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="font-serif text-2xl text-gold-gradient uppercase">Offers</h1>
        <p className="text-[11px] text-[#6B7280] mt-1">
          An offer applies to every piece in a category, or only to one price class within it.
          Combo Offers are not affected.
        </p>
      </div>

      <form onSubmit={add} className="p-4 bg-white border border-[#EAE5D9] rounded-xs grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-[#996515]">
          CATEGORY
          <select value={category} onChange={e => setCategory(e.target.value)} className={input}>
            <option value="">Choose…</option>
            {subcategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-[#996515]">
          CLASS
          <select value={tier} onChange={e => setTier(e.target.value as Offer['tier'])} className={input}>
            {Object.entries(TIER_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="text-xs text-[#996515]">
          OFFER
          <select value={type} onChange={e => setType(e.target.value as Offer['type'])} className={input}>
            <option value="percent">Percentage off</option>
            <option value="bogo">Buy 1 Get 1 Free (same piece)</option>
          </select>
        </label>
        {type === 'percent' ? (
          <label className="text-xs text-[#996515]">
            PERCENT OFF
            <input type="number" required min={1} max={90} value={value} onChange={e => setValue(e.target.value)} className={input} />
          </label>
        ) : (
          <p className="text-[11px] text-[#6B7280] self-end">
            The client gets a second one of the piece they choose, so it needs two in stock.
          </p>
        )}
        <button
          type="submit"
          disabled={saving}
          className="sm:col-span-2 justify-self-start flex items-center gap-2 px-4 py-2.5 bg-[#B8860B] text-black text-xs uppercase tracking-wider font-semibold rounded-xs disabled:opacity-50"
        >
          <Plus className="w-4 h-4" /> Add offer
        </button>
      </form>

      {offers.length === 0 ? (
        <p className="p-8 text-center border border-[#EAE5D9] rounded-xs text-[#6B7280] text-sm">No offers yet.</p>
      ) : (
        <ul className="space-y-2">
          {offers.map(offer => (
            <li key={offer.id} className="p-4 bg-white border border-[#EAE5D9] rounded-xs flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-0">
                <span className="text-sm text-[#18181B] font-medium">{nameOf(offer.category)}</span>
                <span className="ml-3 text-xs text-[#996515] font-semibold">{describe(offer)}</span>
                <p className="text-[11px] text-[#6B7280]">{TIER_LABELS[offer.tier]}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={offer.active}
                disabled={saving}
                onClick={() =>
                  store(
                    offers.map(o => (o.id === offer.id ? { ...o, active: !o.active } : o)),
                    offer.active ? 'Offer switched off' : 'Offer is now live'
                  )
                }
                className={`px-4 py-2 rounded-full text-[11px] uppercase tracking-wider font-semibold disabled:opacity-50 ${
                  offer.active ? 'bg-green-600 text-white' : 'bg-[#EAE5D9] text-[#6B7280]'
                }`}
              >
                {offer.active ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                title="Delete"
                disabled={saving}
                onClick={() => {
                  if (window.confirm(`Delete the ${describe(offer)} offer on ${nameOf(offer.category)}?`)) {
                    store(offers.filter(o => o.id !== offer.id), 'Offer deleted');
                  }
                }}
                className="p-2 border border-[#EAE5D9] rounded-xs text-red-700 hover:border-red-500"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
