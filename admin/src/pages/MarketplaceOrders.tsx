import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Plus, Trash2, Loader2, Store } from 'lucide-react';
import { apiJson } from '../api';
import { Order, Product } from '../types';
import { CHANNEL_BADGES, CHANNEL_LABELS, STATUS_BADGES } from '../statuses';

const input = 'w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs text-[#18181B] focus:border-[#B8860B] focus:outline-none';
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

type Line = { sku: string; quantity: number };
const EMPTY = { channel: 'amazon', externalOrderId: '', orderDate: today(), customerName: '', customerPhone: '', amountINR: '' };

/**
 * Orders sold on Amazon, Flipkart and Meesho, entered by hand. Each one takes
 * its pieces off the same stock as the website. Cancelling one puts the stock
 * back; an RTO puts it back when you mark the parcel received (on Orders).
 */
export const MarketplaceOrdersPage: React.FC = () => {
  const [form, setForm] = useState(EMPTY);
  const [lines, setLines] = useState<Line[]>([{ sku: '', quantity: 1 }]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [saving, setSaving] = useState(false);

  const load = () =>
    apiJson<Order[]>('/api/orders')
      .then(all => setOrders(all.filter(o => o.channel && o.channel !== 'website')))
      .catch(() => {});

  useEffect(() => {
    load();
    apiJson<Product[]>('/api/admin/products').then(setProducts).catch(() => {});
  }, []);

  const bySku = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) if (p.sku) map.set(p.sku.trim().toUpperCase(), p);
    return map;
  }, [products]);

  const setLine = (index: number, patch: Partial<Line>) =>
    setLines(prev => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await apiJson<Order>('/api/admin/marketplace-orders', {
        method: 'POST',
        body: JSON.stringify({ ...form, items: lines.filter(l => l.sku.trim()) }),
      });
      toast.success(`Saved as ${saved.orderNumber} — stock updated`);
      setForm({ ...EMPTY, channel: form.channel, orderDate: form.orderDate });
      setLines([{ sku: '', quantity: 1 }]);
      load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not save the order');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl text-gold-gradient uppercase">Marketplace Orders</h1>
        <p className="text-[11px] text-[#6B7280] mt-1">
          Amazon, Flipkart and Meesho orders. Each one takes stock from the same shelf as the website.
        </p>
      </div>

      <form onSubmit={submit} className="border border-[#EAE5D9] rounded-xs bg-white p-5 space-y-4 text-xs max-w-3xl">
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="text-[#996515] block mb-1">PLATFORM</label>
            <select value={form.channel} onChange={e => setForm({ ...form, channel: e.target.value })} className={input}>
              <option value="amazon">Amazon</option>
              <option value="flipkart">Flipkart</option>
              <option value="meesho">Meesho</option>
            </select>
          </div>
          <div>
            <label className="text-[#996515] block mb-1">ORDER ID</label>
            <input required value={form.externalOrderId} onChange={e => setForm({ ...form, externalOrderId: e.target.value })} placeholder="As on the platform" className={input} />
          </div>
          <div>
            <label className="text-[#996515] block mb-1">ORDER DATE</label>
            <input type="date" required max={today()} value={form.orderDate} onChange={e => setForm({ ...form, orderDate: e.target.value })} className={input} />
          </div>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="text-[#996515] block mb-1">CUSTOMER NAME</label>
            <input required value={form.customerName} onChange={e => setForm({ ...form, customerName: e.target.value })} className={input} />
          </div>
          <div>
            <label className="text-[#996515] block mb-1">CUSTOMER NUMBER</label>
            <input type="tel" value={form.customerPhone} onChange={e => setForm({ ...form, customerPhone: e.target.value })} placeholder="Optional" className={input} />
          </div>
          <div>
            <label className="text-[#996515] block mb-1">AMOUNT (₹)</label>
            <input required inputMode="numeric" value={form.amountINR} onChange={e => setForm({ ...form, amountINR: e.target.value })} placeholder="What the customer paid" className={input} />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-[#996515] block">PRODUCTS</label>
          {lines.map((line, index) => {
            const match = bySku.get(line.sku.trim().toUpperCase());
            return (
              <div key={index} className="flex items-center gap-2">
                <input
                  required={index === 0}
                  list="sku-list"
                  value={line.sku}
                  onChange={e => setLine(index, { sku: e.target.value })}
                  placeholder="SKU"
                  className={`${input} max-w-[180px] uppercase`}
                />
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={line.quantity}
                  onChange={e => setLine(index, { quantity: Number(e.target.value) })}
                  className={`${input} max-w-[80px]`}
                  aria-label="Quantity"
                />
                <span className={`flex-1 truncate ${match ? 'text-[#18181B]' : 'text-[#9CA3AF]'}`}>
                  {line.sku.trim() ? (match ? `${match.name} · ${match.stockQuantity ?? '—'} in stock` : 'No product with this SKU') : ''}
                </span>
                {lines.length > 1 && (
                  <button type="button" onClick={() => setLines(prev => prev.filter((_, i) => i !== index))} aria-label="Remove line" className="p-2 text-red-700 hover:bg-red-50 rounded-xs">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
          <datalist id="sku-list">
            {[...bySku.entries()].slice(0, 2000).map(([sku, p]) => <option key={sku} value={sku}>{p.name}</option>)}
          </datalist>
          <button type="button" onClick={() => setLines(prev => [...prev, { sku: '', quantity: 1 }])} className="text-[#996515] flex items-center gap-1 hover:underline">
            <Plus className="w-3.5 h-3.5" /> Another product
          </button>
        </div>

        <button
          disabled={saving}
          className="px-5 py-2.5 bg-[#B8860B] text-black font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] flex items-center gap-2 disabled:opacity-50"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Save order
        </button>
      </form>

      <div className="border border-[#EAE5D9] rounded-xs bg-white overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[#FBF9F5] text-[#996515] uppercase text-[10px] tracking-wider">
            <tr>
              <th className="p-3 text-left">Order</th>
              <th className="p-3 text-left">Platform</th>
              <th className="p-3 text-left">Date</th>
              <th className="p-3 text-left">Customer</th>
              <th className="p-3 text-left">Items</th>
              <th className="p-3 text-right">Amount</th>
              <th className="p-3 text-left">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE5D9]">
            {orders.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-[#6B7280]"><Store className="w-5 h-5 mx-auto mb-2" />No marketplace orders yet.</td></tr>
            )}
            {orders.map(o => (
              <tr key={o.id}>
                <td className="p-3 font-serif text-[#B8860B]">{o.orderNumber}</td>
                <td className="p-3">
                  <span className={`px-2 py-0.5 text-[10px] rounded-xs border ${CHANNEL_BADGES[o.channel ?? 'website']}`}>
                    {CHANNEL_LABELS[o.channel ?? 'website']}
                  </span>
                  <span className="block text-[10px] text-[#6B7280] mt-1">{o.externalOrderId}</span>
                </td>
                <td className="p-3">{new Date(o.createdAt).toLocaleDateString('en-IN')}</td>
                <td className="p-3">{o.customerName}<span className="block text-[10px] text-[#6B7280]">{o.customerPhone}</span></td>
                <td className="p-3">{o.items.map(i => `${i.product.name} × ${i.quantity}`).join(', ')}</td>
                <td className="p-3 text-right font-mono">₹{o.totalINR.toLocaleString('en-IN')}</td>
                <td className="p-3">
                  <span className={`px-2 py-0.5 text-[10px] rounded-full border ${STATUS_BADGES[o.orderStatus]}`}>{o.orderStatus}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="p-3 text-[10px] text-[#6B7280] border-t border-[#EAE5D9]">
          Change a status, cancel, or mark an RTO received on the Orders page (filter by channel).
        </p>
      </div>
    </div>
  );
};
