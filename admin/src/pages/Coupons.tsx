import React, { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Plus, Loader2, Trash2, Edit2, X, TicketPercent } from 'lucide-react';
import { apiJson } from '../api';
import { Coupon } from '../types';

const input = 'w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs text-[#18181B] focus:border-[#B8860B] focus:outline-none';

type Form = {
  code: string; kind: 'percent' | 'flat'; value: string; maxDiscountINR: string; minCartINR: string;
  startsAt: string; expiresAt: string; totalLimit: string; perCustomerLimit: string;
  combineOffers: boolean; combineCombos: boolean; active: boolean;
};
const EMPTY: Form = {
  code: '', kind: 'percent', value: '', maxDiscountINR: '', minCartINR: '', startsAt: '', expiresAt: '',
  totalLimit: '', perCustomerLimit: '1', combineOffers: false, combineCombos: false, active: true,
};
/** "2026-12-31T23:59" in the shop's time, for a datetime-local box. */
const local = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const toForm = (c: Coupon): Form => ({
  code: c.code, kind: c.kind, value: String(c.value), maxDiscountINR: c.maxDiscountINR?.toString() ?? '',
  minCartINR: c.minCartINR ? String(c.minCartINR) : '', startsAt: local(c.startsAt), expiresAt: local(c.expiresAt),
  totalLimit: c.totalLimit?.toString() ?? '', perCustomerLimit: c.perCustomerLimit?.toString() ?? '',
  combineOffers: c.combineOffers, combineCombos: c.combineCombos, active: c.active,
});

const describe = (c: Coupon) =>
  `${c.kind === 'percent' ? `${c.value}% off` : `₹${c.value} off`}` +
  (c.maxDiscountINR ? ` (up to ₹${c.maxDiscountINR})` : '') +
  (c.minCartINR ? ` · bag ₹${c.minCartINR}+` : '');

const state = (c: Coupon) => {
  const now = Date.now();
  if (!c.active) return { label: 'Off', tone: 'text-[#6B7280] border-[#D8D2C4]' };
  if (c.expiresAt && Date.parse(c.expiresAt) < now) return { label: 'Expired', tone: 'text-red-700 border-red-500/30' };
  if (c.startsAt && Date.parse(c.startsAt) > now) return { label: 'Scheduled', tone: 'text-blue-700 border-blue-500/30' };
  if (c.totalLimit !== null && c.usedCount >= c.totalLimit) return { label: 'Used up', tone: 'text-amber-700 border-amber-500/30' };
  return { label: 'Live', tone: 'text-emerald-700 border-emerald-500/30' };
};

/** Coupon codes customers type at the cart. Prices are always worked out on the server. */
export const CouponsPage: React.FC = () => {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Coupon | 'new' | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);

  const load = () =>
    apiJson<Coupon[]>('/api/admin/coupons')
      .then(setCoupons)
      .catch((err: any) => toast.error(err?.message || 'Could not load coupons'))
      .finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const open = (c: Coupon | 'new') => {
    setEditing(c);
    setForm(c === 'new' ? EMPTY : toForm(c));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const when = (v: string) => (v ? new Date(v).toISOString() : null);
    const body = {
      ...form,
      code: form.code.trim().toUpperCase(),
      maxDiscountINR: form.kind === 'percent' ? form.maxDiscountINR || null : null,
      minCartINR: form.minCartINR || null,
      totalLimit: form.totalLimit || null,
      perCustomerLimit: form.perCustomerLimit || null,
      startsAt: when(form.startsAt),
      expiresAt: when(form.expiresAt),
    };
    try {
      if (editing === 'new') {
        await apiJson('/api/admin/coupons', { method: 'POST', body: JSON.stringify(body) });
        toast.success(`Coupon ${body.code} created`);
      } else if (editing) {
        await apiJson(`/api/admin/coupons/${editing.id}`, { method: 'PUT', body: JSON.stringify(body) });
        toast.success('Saved');
      }
      setEditing(null);
      load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (c: Coupon) => {
    setCoupons(prev => prev.map(x => (x.id === c.id ? { ...x, active: !c.active } : x)));
    try {
      await apiJson(`/api/admin/coupons/${c.id}`, { method: 'PUT', body: JSON.stringify({ active: !c.active }) });
      toast.success(`${c.code} is ${c.active ? 'off' : 'on'}`);
    } catch (err: any) {
      toast.error(err?.message || 'Could not change it');
      load();
    }
  };

  const remove = async (c: Coupon) => {
    if (!window.confirm(`Delete the coupon ${c.code}?`)) return;
    try {
      await apiJson(`/api/admin/coupons/${c.id}`, { method: 'DELETE' });
      toast.success('Deleted');
      load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete it');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl text-gold-gradient uppercase">Coupons</h1>
          <p className="text-[11px] text-[#6B7280] mt-1">Codes customers type in the bag. Switch one off any time.</p>
        </div>
        <button
          onClick={() => open('new')}
          className="px-4 py-2.5 bg-[#B8860B] text-black text-xs font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> New coupon
        </button>
      </div>

      <div className="border border-[#EAE5D9] rounded-xs bg-white overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[#FBF9F5] text-[#996515] uppercase text-[10px] tracking-wider">
            <tr>
              <th className="p-3 text-left">Code</th>
              <th className="p-3 text-left">Discount</th>
              <th className="p-3 text-left">Valid</th>
              <th className="p-3 text-left">Used</th>
              <th className="p-3 text-left">With offers</th>
              <th className="p-3 text-left">Status</th>
              <th className="p-3 text-left">On / off</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE5D9]">
            {loading && <tr><td colSpan={8} className="p-8 text-center"><Loader2 className="w-5 h-5 animate-spin inline text-[#B8860B]" /></td></tr>}
            {!loading && coupons.length === 0 && (
              <tr><td colSpan={8} className="p-8 text-center text-[#6B7280]"><TicketPercent className="w-5 h-5 mx-auto mb-2" />No coupons yet.</td></tr>
            )}
            {coupons.map(c => {
              const s = state(c);
              return (
                <tr key={c.id}>
                  <td className="p-3 font-mono font-semibold text-[#18181B]">{c.code}</td>
                  <td className="p-3">{describe(c)}</td>
                  <td className="p-3 text-[#4B5563]">
                    {c.startsAt ? new Date(c.startsAt).toLocaleDateString('en-IN') : 'Now'} → {c.expiresAt ? new Date(c.expiresAt).toLocaleDateString('en-IN') : 'No end'}
                  </td>
                  <td className="p-3">
                    {c.usedCount}{c.totalLimit !== null ? ` / ${c.totalLimit}` : ''}
                    {c.perCustomerLimit !== null && <span className="block text-[10px] text-[#6B7280]">{c.perCustomerLimit} per customer</span>}
                  </td>
                  <td className="p-3 text-[#4B5563]">
                    {[c.combineOffers && 'Offers', c.combineCombos && 'Combos'].filter(Boolean).join(', ') || 'No'}
                  </td>
                  <td className="p-3"><span className={`px-2 py-0.5 text-[10px] border rounded-xs ${s.tone}`}>{s.label}</span></td>
                  <td className="p-3">
                    <button
                      role="switch"
                      aria-checked={c.active}
                      aria-label={`${c.code} on or off`}
                      onClick={() => toggle(c)}
                      className={`relative w-9 h-5 rounded-full transition-colors duration-200 ${c.active ? 'bg-[#B8860B]' : 'bg-[#D8D2C4]'}`}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all duration-200 ${c.active ? 'left-[18px]' : 'left-0.5'}`} />
                    </button>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    <button onClick={() => open(c)} aria-label="Edit" className="p-1.5 hover:text-[#B8860B]"><Edit2 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => remove(c)} aria-label="Delete" className="p-1.5 text-red-700 hover:bg-red-50 rounded-xs"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center p-4 overflow-y-auto">
          <form onSubmit={save} className="bg-white w-full max-w-xl rounded-xs border border-[#EAE5D9] shadow-xl mt-10 text-xs">
            <div className="flex items-center justify-between p-5 border-b border-[#EAE5D9]">
              <h2 className="font-serif text-xl text-gold-gradient uppercase">{editing === 'new' ? 'New coupon' : `Edit ${editing.code}`}</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close"><X className="w-5 h-5 text-[#6B7280]" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[#996515] block mb-1">CODE</label>
                  <input required value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })} placeholder="WELCOME10" className={`${input} font-mono`} />
                </div>
                <div>
                  <label className="text-[#996515] block mb-1">TYPE</label>
                  <select value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value as Form['kind'] })} className={input}>
                    <option value="percent">% off</option>
                    <option value="flat">₹ off</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[#996515] block mb-1">{form.kind === 'percent' ? 'PERCENT OFF' : 'RUPEES OFF'}</label>
                  <input required type="number" min={1} max={form.kind === 'percent' ? 100 : undefined} value={form.value} onChange={e => setForm({ ...form, value: e.target.value })} className={input} />
                </div>
                {form.kind === 'percent' && (
                  <div>
                    <label className="text-[#996515] block mb-1">MOST IT CAN TAKE OFF (₹)</label>
                    <input type="number" min={1} value={form.maxDiscountINR} onChange={e => setForm({ ...form, maxDiscountINR: e.target.value })} placeholder="No limit" className={input} />
                  </div>
                )}
              </div>
              <div>
                <label className="text-[#996515] block mb-1">MINIMUM BAG VALUE (₹)</label>
                <input type="number" min={1} value={form.minCartINR} onChange={e => setForm({ ...form, minCartINR: e.target.value })} placeholder="None" className={input} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[#996515] block mb-1">STARTS</label>
                  <input type="datetime-local" value={form.startsAt} onChange={e => setForm({ ...form, startsAt: e.target.value })} className={input} />
                </div>
                <div>
                  <label className="text-[#996515] block mb-1">EXPIRES</label>
                  <input type="datetime-local" value={form.expiresAt} onChange={e => setForm({ ...form, expiresAt: e.target.value })} className={input} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[#996515] block mb-1">TOTAL USES</label>
                  <input type="number" min={1} value={form.totalLimit} onChange={e => setForm({ ...form, totalLimit: e.target.value })} placeholder="No limit" className={input} />
                </div>
                <div>
                  <label className="text-[#996515] block mb-1">USES PER CUSTOMER</label>
                  <input type="number" min={1} value={form.perCustomerLimit} onChange={e => setForm({ ...form, perCustomerLimit: e.target.value })} placeholder="No limit" className={input} />
                  <p className="text-[10px] text-[#6B7280] mt-1">A limit here means the customer must be signed in to use it.</p>
                </div>
              </div>
              <div className="space-y-2">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.combineOffers} onChange={e => setForm({ ...form, combineOffers: e.target.checked })} />
                  Also works on pieces already on offer
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.combineCombos} onChange={e => setForm({ ...form, combineCombos: e.target.checked })} />
                  Also works on combo offers
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} />
                  On (customers can use it)
                </label>
              </div>
            </div>
            <div className="p-5 border-t border-[#EAE5D9] flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 border border-[#EAE5D9] rounded-xs">Cancel</button>
              <button disabled={saving} className="px-5 py-2 bg-[#B8860B] text-black font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] flex items-center gap-2 disabled:opacity-50">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
