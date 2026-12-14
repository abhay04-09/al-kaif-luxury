import React, { useState } from 'react';
import { Archive, ArchiveRestore, FolderInput, LayoutGrid, Loader2, Star, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { apiJson } from '../api';
import { Category, Product } from '../types';

type Collection = { id: string; name: string; productIds?: string[] };
type Action = null | 'collection' | 'category';

/** Runs `job` for every item, a few at a time, and counts what failed. */
async function eachOf<T>(items: T[], job: (item: T) => Promise<unknown>): Promise<number> {
  let failed = 0;
  for (let i = 0; i < items.length; i += 4) {
    const results = await Promise.allSettled(items.slice(i, i + 4).map(job));
    failed += results.filter(r => r.status === 'rejected').length;
  }
  return failed;
}

/**
 * The bar that appears once products are ticked: one action for all of them
 * at once, instead of opening each product in turn.
 */
export const BulkActions: React.FC<{
  selected: Product[];
  archived: boolean;
  collections: Collection[];
  categories: Category[];
  onClear: () => void;
  onDone: () => Promise<void> | void;
}> = ({ selected, archived, collections, categories, onClear, onDone }) => {
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<Action>(null);
  const [collectionId, setCollectionId] = useState('');
  const [category, setCategory] = useState(categories[0]?.id ?? '');
  const [subcategory, setSubcategory] = useState('');

  const n = selected.length;
  const label = `${n} product${n === 1 ? '' : 's'}`;
  const subOptions = categories.find(c => c.id === category)?.children ?? [];

  const run = async (what: string, job: () => Promise<number>) => {
    setBusy(true);
    try {
      const failed = await job();
      if (failed > 0) toast.error(`${what}: ${n - failed} done, ${failed} failed. Try those again.`);
      else toast.success(`${what}: ${label} done`);
      setAction(null);
      await onDone();
    } catch (err: any) {
      toast.error(err?.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const setArchived = (to: boolean) => {
    if (!window.confirm(to
      ? `Archive ${label}? They disappear from the website, and can be restored from Archived.`
      : `Restore ${label} to the catalogue?`)) return;
    run(to ? 'Archived' : 'Restored', () =>
      eachOf(selected, p => apiJson(`/api/products/${p.id}/archive`, { method: 'PUT', body: JSON.stringify({ archived: to }) }))
    );
  };

  const setFeatured = (to: boolean) =>
    run(to ? 'Marked featured' : 'Removed from featured', () =>
      eachOf(selected, p => apiJson(`/api/products/${p.id}`, { method: 'PUT', body: JSON.stringify({ featured: to }) }))
    );

  const addToCollection = () => {
    const k = collections.find(c => c.id === collectionId);
    if (!k) return toast.error('Choose a collection');
    run(`Added to ${k.name}`, async () => {
      // Read the shelf as it is now, so pieces already on it keep their place.
      const fresh = await apiJson<Collection[]>('/api/admin/collections');
      const current = fresh.find(c => c.id === k.id)?.productIds ?? [];
      const ids = [...current, ...selected.map(p => p.id).filter(id => !current.includes(id))];
      await apiJson(`/api/admin/collections/${k.id}/products`, { method: 'PUT', body: JSON.stringify({ productIds: ids }) });
      return 0;
    });
  };

  const moveCategory = () => {
    if (!category) return toast.error('Choose a category');
    if (subOptions.length > 0 && !subcategory) return toast.error('Choose a sub-category');
    const name = subOptions.find(s => s.id === subcategory)?.name ?? categories.find(c => c.id === category)?.name;
    if (!window.confirm(`Move ${label} to ${name}? Their web addresses stay the same.`)) return;
    run(`Moved to ${name}`, () =>
      eachOf(selected, p =>
        apiJson(`/api/products/${p.id}`, { method: 'PUT', body: JSON.stringify({ category, subcategory }) })
      )
    );
  };

  const btn =
    'px-3 py-2 text-[11px] uppercase tracking-wider rounded-xs border border-[#B8860B]/60 text-[#996515] hover:border-[#B8860B] hover:text-[#B8860B] transition-colors duration-150 flex items-center gap-1.5 disabled:opacity-50';
  const field = 'bg-white border border-[#EAE5D9] p-2 rounded-xs text-xs text-[#18181B]';

  return (
    <div className="sticky top-2 z-30 border border-[#B8860B] bg-[#FFFBF0] rounded-xs p-3 space-y-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[#18181B] mr-2">{label} ticked</span>
        {!archived && (
          <>
            <button className={btn} disabled={busy} onClick={() => setAction(action === 'collection' ? null : 'collection')}>
              <LayoutGrid className="w-3.5 h-3.5" /> Add to collection
            </button>
            <button className={btn} disabled={busy} onClick={() => setAction(action === 'category' ? null : 'category')}>
              <FolderInput className="w-3.5 h-3.5" /> Change category
            </button>
            <button className={btn} disabled={busy} onClick={() => setFeatured(true)}>
              <Star className="w-3.5 h-3.5" /> Featured
            </button>
            <button className={btn} disabled={busy} onClick={() => setFeatured(false)}>
              <Star className="w-3.5 h-3.5 opacity-40" /> Not featured
            </button>
          </>
        )}
        <button className={btn} disabled={busy} onClick={() => setArchived(!archived)}>
          {archived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
          {archived ? 'Restore' : 'Archive'}
        </button>
        {busy && <Loader2 className="w-4 h-4 animate-spin text-[#B8860B]" />}
        <button onClick={onClear} disabled={busy} className="ml-auto text-[11px] text-[#6B7280] hover:text-[#18181B] flex items-center gap-1">
          <X className="w-3.5 h-3.5" /> Clear ticks
        </button>
      </div>

      {action === 'collection' && (
        <div className="flex flex-wrap items-center gap-2">
          <select value={collectionId} onChange={e => setCollectionId(e.target.value)} className={field}>
            <option value="">Choose a collection…</option>
            {collections.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
          <button onClick={addToCollection} disabled={busy || !collectionId} className="px-3 py-2 bg-[#B8860B] text-black text-[11px] font-semibold uppercase tracking-wider rounded-xs disabled:opacity-50">
            Add {label}
          </button>
          <span className="text-[10px] text-[#6B7280]">Pieces already in it stay where they are; the new ones go at the end.</span>
        </div>
      )}

      {action === 'category' && (
        <div className="flex flex-wrap items-center gap-2">
          <select value={category} onChange={e => { setCategory(e.target.value); setSubcategory(''); }} className={field}>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {subOptions.length > 0 && (
            <select value={subcategory} onChange={e => setSubcategory(e.target.value)} className={field}>
              <option value="">Choose a sub-category…</option>
              {subOptions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <button onClick={moveCategory} disabled={busy} className="px-3 py-2 bg-[#B8860B] text-black text-[11px] font-semibold uppercase tracking-wider rounded-xs disabled:opacity-50">
            Move {label}
          </button>
        </div>
      )}
    </div>
  );
};
