import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  Plus, Search, X, Loader2, Trash2, ArrowUp, ArrowDown, ArrowDownAZ, Eye, EyeOff, ExternalLink, ImageOff, Save,
} from 'lucide-react';
import { apiJson } from '../api';
import { Collection, Product } from '../types';

const SITE = 'https://www.alkaif.in';

const input = 'w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs text-[#18181B] focus:border-[#B8860B] focus:outline-none';

/**
 * Collections: groups of products shown together on the website, at
 * alkaif.in/collections/<address>. A product can be in any number of them and
 * is still one product with one stock count.
 */
export const CollectionsPage: React.FC<{ onNewProduct: (collectionId: string) => void }> = ({ onNewProduct }) => {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = async () => {
    try {
      const [cols, items] = await Promise.all([
        apiJson<Collection[]>('/api/admin/collections'),
        apiJson<Product[]>('/api/admin/products'),
      ]);
      setCollections(cols);
      setProducts(items);
    } catch (err: any) {
      toast.error(err?.message || 'Could not load collections');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const selected = collections.find(k => k.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl text-gold-gradient uppercase">Collections</h1>
          <p className="text-[11px] text-[#6B7280] mt-1">
            {loading ? 'Loading…' : `${collections.length} collections · a product can be in many, with one stock`}
          </p>
        </div>
        <button
          onClick={() => { setCreating(true); setSelectedId(null); }}
          className="px-4 py-2.5 bg-[#B8860B] text-black text-xs font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          New collection
        </button>
      </div>

      <div className="grid lg:grid-cols-[320px_1fr] gap-6 items-start">
        <div className="border border-[#EAE5D9] rounded-xs bg-white divide-y divide-[#EAE5D9]">
          {loading && <div className="p-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#B8860B]" /></div>}
          {!loading && collections.length === 0 && (
            <p className="p-6 text-xs text-[#6B7280] text-center">No collections yet.</p>
          )}
          {collections.map(k => (
            <button
              key={k.id}
              onClick={() => { setSelectedId(k.id); setCreating(false); }}
              className={`w-full text-left p-3 flex items-center gap-3 text-xs transition-colors duration-150 ${
                k.id === selectedId ? 'bg-[#FBF5E6]' : 'hover:bg-[#FBF9F5]'
              }`}
            >
              {k.image ? (
                <img src={k.image} alt="" className="w-10 h-10 object-cover rounded-xs border border-[#EAE5D9]" />
              ) : (
                <span className="w-10 h-10 rounded-xs border border-dashed border-[#D8D2C4] flex items-center justify-center">
                  <ImageOff className="w-4 h-4 text-[#9CA3AF]" />
                </span>
              )}
              <span className="flex-1 min-w-0">
                <span className="block font-medium text-[#18181B] truncate">{k.name}</span>
                <span className="text-[10px] text-[#6B7280]">{k.productIds.length} products · /collections/{k.id}</span>
              </span>
              {!k.active && <span className="text-[9px] uppercase tracking-wider text-[#6B7280] border border-[#D8D2C4] px-1.5 py-0.5 rounded-xs">Off</span>}
            </button>
          ))}
        </div>

        {creating && (
          <CollectionForm
            key="new"
            onSaved={async saved => { setCreating(false); await load(); setSelectedId(saved.id); }}
            onCancel={() => setCreating(false)}
          />
        )}
        {selected && !creating && (
          <CollectionEditor
            key={selected.id}
            collection={selected}
            products={products}
            onChanged={load}
            onDeleted={() => { setSelectedId(null); load(); }}
            onNewProduct={() => onNewProduct(selected.id)}
          />
        )}
        {!selected && !creating && !loading && (
          <p className="text-xs text-[#6B7280] p-6 border border-dashed border-[#EAE5D9] rounded-xs">
            Choose a collection to change its products, name and Google details, or make a new one.
          </p>
        )}
      </div>
    </div>
  );
};

/** Name, description, picture and Google details. */
const CollectionForm: React.FC<{
  collection?: Collection;
  onSaved: (saved: { id: string }) => void;
  onCancel?: () => void;
}> = ({ collection, onSaved, onCancel }) => {
  const [form, setForm] = useState({
    name: collection?.name ?? '',
    description: collection?.description ?? '',
    image: collection?.image ?? '',
    seoTitle: collection?.seoTitle ?? '',
    seoDescription: collection?.seoDescription ?? '',
    sort: collection?.sort ?? 0,
  });
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await apiJson<{ id: string }>(
        collection ? `/api/admin/collections/${collection.id}` : '/api/admin/collections',
        { method: collection ? 'PUT' : 'POST', body: JSON.stringify(form) }
      );
      toast.success(collection ? 'Saved' : 'Collection created');
      onSaved(saved);
    } catch (err: any) {
      toast.error(err?.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="border border-[#EAE5D9] rounded-xs bg-white p-5 space-y-4 text-xs">
      <div className="grid sm:grid-cols-[1fr_120px] gap-4">
        <div>
          <label className="text-[#996515] block mb-1">NAME</label>
          <input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={input} />
          {!collection && form.name && (
            <p className="text-[10px] text-[#6B7280] mt-1">
              Address: /collections/{form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}
            </p>
          )}
        </div>
        <div>
          <label className="text-[#996515] block mb-1">ORDER</label>
          <input type="number" value={form.sort} onChange={e => setForm({ ...form, sort: Number(e.target.value) })} className={input} />
        </div>
      </div>
      <div>
        <label className="text-[#996515] block mb-1">DESCRIPTION</label>
        <textarea
          rows={3}
          value={form.description}
          onChange={e => setForm({ ...form, description: e.target.value })}
          placeholder="Shown at the top of the collection page. A few sentences help Google too."
          className={input}
        />
      </div>
      <div>
        <label className="text-[#996515] block mb-1">PICTURE URL</label>
        <input
          value={form.image}
          onChange={e => setForm({ ...form, image: e.target.value })}
          placeholder="Empty = the first product's photo"
          className={input}
        />
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="text-[#996515] block mb-1">SEO TITLE</label>
          <input value={form.seoTitle} onChange={e => setForm({ ...form, seoTitle: e.target.value })} placeholder="Empty = the name" className={input} />
          <p className="text-[10px] text-[#6B7280] mt-1">{form.seoTitle.length}/60</p>
        </div>
        <div>
          <label className="text-[#996515] block mb-1">SEO DESCRIPTION</label>
          <textarea rows={2} value={form.seoDescription} onChange={e => setForm({ ...form, seoDescription: e.target.value })} className={input} />
          <p className="text-[10px] text-[#6B7280] mt-1">{form.seoDescription.length}/160</p>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          disabled={saving}
          className="px-4 py-2 bg-[#B8860B] text-black font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] flex items-center gap-2 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {collection ? 'Save details' : 'Create collection'}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="px-4 py-2 border border-[#EAE5D9] rounded-xs text-[#4B5563]">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};

const CollectionEditor: React.FC<{
  collection: Collection;
  products: Product[];
  onChanged: () => void;
  onDeleted: () => void;
  onNewProduct: () => void;
}> = ({ collection, products, onChanged, onDeleted, onNewProduct }) => {
  const [ids, setIds] = useState<string[]>(collection.productIds);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const dirty = ids.join() !== collection.productIds.join();

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const inside = new Set(ids);
    return products
      .filter(p => !inside.has(p.id) && `${p.name} ${p.sku ?? ''}`.toLowerCase().includes(q))
      .slice(0, 30);
  }, [search, products, ids]);

  const move = (index: number, by: number) => {
    const next = [...ids];
    const [item] = next.splice(index, 1);
    next.splice(Math.max(0, Math.min(next.length, index + by)), 0, item);
    setIds(next);
  };

  const saveProducts = async (sortByName = false) => {
    setSaving(true);
    try {
      const saved = await apiJson<{ productIds: string[] }>(`/api/admin/collections/${collection.id}/products`, {
        method: 'PUT',
        body: JSON.stringify({ productIds: ids, sortByName }),
      });
      setIds(saved.productIds);
      toast.success('Products saved');
      onChanged();
    } catch (err: any) {
      toast.error(err?.message || 'Could not save the products');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async () => {
    try {
      await apiJson(`/api/admin/collections/${collection.id}`, {
        method: 'PUT',
        body: JSON.stringify({ active: !collection.active }),
      });
      toast.success(collection.active ? 'Hidden from the website' : 'Shown on the website');
      onChanged();
    } catch (err: any) {
      toast.error(err?.message || 'Could not change it');
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete the collection "${collection.name}"? Its products stay in the shop.`)) return;
    try {
      await apiJson(`/api/admin/collections/${collection.id}`, { method: 'DELETE' });
      toast.success('Collection deleted');
      onDeleted();
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete it');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <h2 className="font-serif text-xl text-[#18181B] mr-auto">{collection.name}</h2>
        <a
          href={`${SITE}/collections/${collection.id}`}
          target="_blank"
          rel="noreferrer"
          className="px-3 py-2 border border-[#EAE5D9] rounded-xs text-[#4B5563] hover:border-[#B8860B] flex items-center gap-1.5"
        >
          <ExternalLink className="w-3.5 h-3.5" /> View
        </a>
        <button
          onClick={toggleActive}
          className="px-3 py-2 border border-[#EAE5D9] rounded-xs text-[#4B5563] hover:border-[#B8860B] flex items-center gap-1.5"
        >
          {collection.active ? <><EyeOff className="w-3.5 h-3.5" /> Hide</> : <><Eye className="w-3.5 h-3.5" /> Show</>}
        </button>
        <button onClick={remove} className="px-3 py-2 border border-red-500/30 text-red-700 rounded-xs hover:bg-red-50 flex items-center gap-1.5">
          <Trash2 className="w-3.5 h-3.5" /> Delete
        </button>
      </div>

      <div className="border border-[#EAE5D9] rounded-xs bg-white p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Add a product: search by name or SKU"
              className={`${input} pl-9`}
            />
          </div>
          <button
            onClick={onNewProduct}
            className="px-3 py-2.5 border border-[#B8860B] text-[#996515] font-semibold uppercase tracking-wider rounded-xs hover:bg-[#FBF5E6] flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> New product here
          </button>
        </div>

        {matches.length > 0 && (
          <div className="border border-[#EAE5D9] rounded-xs divide-y divide-[#EAE5D9] max-h-64 overflow-y-auto">
            {matches.map(p => (
              <button
                key={p.id}
                onClick={() => setIds(prev => [...prev, p.id])}
                className="w-full text-left px-3 py-2 flex items-center gap-3 hover:bg-[#FBF9F5]"
              >
                <Plus className="w-3.5 h-3.5 text-[#B8860B]" />
                <span className="flex-1 truncate">{p.name}</span>
                <span className="text-[10px] text-[#6B7280]">{p.sku}</span>
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[#6B7280]">{ids.length} products, in the order shown on the website</span>
          <div className="flex gap-2">
            <button
              onClick={() => saveProducts(true)}
              disabled={saving || ids.length < 2}
              className="px-3 py-2 border border-[#EAE5D9] rounded-xs text-[#4B5563] hover:border-[#B8860B] flex items-center gap-1.5 disabled:opacity-50"
            >
              <ArrowDownAZ className="w-3.5 h-3.5" /> Sort A–Z and save
            </button>
            <button
              onClick={() => saveProducts(false)}
              disabled={saving || !dirty}
              className="px-4 py-2 bg-[#B8860B] text-black font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] flex items-center gap-1.5 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save products
            </button>
          </div>
        </div>

        <div className="border border-[#EAE5D9] rounded-xs divide-y divide-[#EAE5D9] max-h-[480px] overflow-y-auto">
          {ids.length === 0 && <p className="p-6 text-center text-[#6B7280]">No products yet. Search above to add some.</p>}
          {ids.map((id, index) => {
            const p = byId.get(id);
            return (
              <div key={id} className="px-3 py-2 flex items-center gap-3">
                <span className="w-6 text-right text-[10px] text-[#9CA3AF]">{index + 1}</span>
                {p?.image ? (
                  <img src={p.image} alt="" className="w-8 h-8 object-cover rounded-xs border border-[#EAE5D9]" />
                ) : (
                  <span className="w-8 h-8 rounded-xs border border-dashed border-[#D8D2C4]" title="No photo: hidden from the website" />
                )}
                <span className="flex-1 min-w-0 truncate">{p?.name ?? id}</span>
                <span className="text-[10px] text-[#6B7280] w-24 truncate">{p?.sku}</span>
                <button onClick={() => move(index, -1)} disabled={index === 0} aria-label="Move up" className="p-1 disabled:opacity-30 hover:text-[#B8860B]">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => move(index, 1)} disabled={index === ids.length - 1} aria-label="Move down" className="p-1 disabled:opacity-30 hover:text-[#B8860B]">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => setIds(prev => prev.filter(x => x !== id))} aria-label="Remove from collection" className="p-1 text-red-700 hover:bg-red-50 rounded-xs">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <CollectionForm key={`${collection.id}-form`} collection={collection} onSaved={() => onChanged()} />
    </div>
  );
};
