import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Pencil, FolderTree, CornerDownRight, Check, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { apiJson } from '../api';
import { Category } from '../types';

export const CategoriesPage: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [newTopName, setNewTopName] = useState('');
  const [subInputs, setSubInputs] = useState<Record<string, string>>({});
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [seoFor, setSeoFor] = useState<string | null>(null);

  const refresh = () => apiJson<Category[]>('/api/categories').then(setCategories).catch(() => {});
  useEffect(() => { refresh(); }, []);

  const addCategory = async (name: string, parentId?: string) => {
    if (!name.trim()) return;
    try {
      await apiJson('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), parentId }),
      });
      await refresh();
      toast.success(parentId ? 'Sub-category added' : 'Category added');
    } catch (err: any) {
      toast.error(err?.message || 'Could not add the category');
    }
  };

  const startRename = (cat: Category) => {
    setRenamingId(cat.id);
    setRenameValue(cat.name);
  };

  const commitRename = async () => {
    if (!renamingId) return;
    const name = renameValue.trim();
    setRenamingId(null);
    if (!name) return;
    try {
      await apiJson(`/api/categories/${renamingId}`, {
        method: 'PUT',
        body: JSON.stringify({ name }),
      });
      await refresh();
      toast.success('Category renamed');
    } catch (err: any) {
      toast.error(err?.message || 'Could not rename the category');
    }
  };

  const deleteCategory = async (cat: Category, isTop: boolean) => {
    const warning = isTop
      ? `Delete "${cat.name}" and ALL its sub-categories? Products keep their tag but won't show under this filter anymore.`
      : `Delete sub-category "${cat.name}"?`;
    if (!window.confirm(warning)) return;
    try {
      await apiJson(`/api/categories/${cat.id}`, { method: 'DELETE' });
      await refresh();
      toast.success('Category deleted');
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete the category');
    }
  };

  const renameInput = (
    <span className="inline-flex items-center gap-1.5">
      <input
        autoFocus
        type="text"
        value={renameValue}
        onChange={e => setRenameValue(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') commitRename();
          if (e.key === 'Escape') setRenamingId(null);
        }}
        className="bg-[#FBF9F5] border border-[#B8860B] text-xs p-1.5 rounded-xs focus:outline-none w-44"
      />
      <button onClick={commitRename} className="p-1 text-emerald-700 hover:text-emerald-700"><Check className="w-3.5 h-3.5" /></button>
      <button onClick={() => setRenamingId(null)} className="p-1 text-[#6B7280] hover:text-[#18181B]"><X className="w-3.5 h-3.5" /></button>
    </span>
  );

  return (
    <div className="space-y-6 max-w-3xl">
      <h1 className="font-serif text-2xl text-gold-gradient uppercase flex items-center gap-3">
        <FolderTree className="w-6 h-6 text-[#B8860B]" />
        Categories
      </h1>

      {/* Add top-level category */}
      <form
        onSubmit={e => {
          e.preventDefault();
          addCategory(newTopName);
          setNewTopName('');
        }}
        className="flex gap-3"
      >
        <input
          type="text"
          value={newTopName}
          onChange={e => setNewTopName(e.target.value)}
          placeholder="New category name (e.g. Accessories)"
          className="flex-1 bg-[#FBF9F5] border border-[#EAE5D9] text-xs p-3 rounded-xs focus:border-[#B8860B] focus:outline-none"
        />
        <button
          type="submit"
          className="px-4 py-2.5 bg-[#B8860B] text-black text-xs font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>Add Category</span>
        </button>
      </form>

      {/* Category tree */}
      <div className="space-y-4">
        {categories.map(cat => (
          <div key={cat.id} className="bg-[#FFFFFF] border border-[#EAE5D9] rounded-xs">
            <div className="p-4 flex items-center justify-between border-b border-[#EAE5D9]">
              <div>
                {renamingId === cat.id ? (
                  renameInput
                ) : (
                  <>
                    <span className="font-serif text-lg text-[#B8860B]">{cat.name}</span>
                    <span className="text-[10px] text-[#6B7280] font-mono ml-2">/{cat.id}</span>
                  </>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setSeoFor(seoFor === cat.id ? null : cat.id)}
                  className="px-2 py-1 text-[10px] uppercase tracking-wider border border-[#EAE5D9] hover:border-[#B8860B] text-[#996515] rounded-xs"
                  title="Description and Google details for this category's page"
                >
                  SEO
                </button>
                <button
                  onClick={() => startRename(cat)}
                  className="p-1.5 border border-[#EAE5D9] hover:border-[#B8860B] text-[#996515] rounded-xs"
                  title="Rename"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => deleteCategory(cat, true)}
                  className="p-1.5 border border-[#EAE5D9] hover:border-red-500 text-red-700 rounded-xs"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {seoFor === cat.id && <SeoEditor category={cat} onSaved={() => { setSeoFor(null); refresh(); }} />}

            {/* Sub-categories */}
            <div className="p-4 space-y-2">
              {(cat.children ?? []).map(sub => (
                <React.Fragment key={sub.id}>
                <div className="flex items-center justify-between text-xs pl-2">
                  <div className="flex items-center gap-2 text-[#18181B]">
                    <CornerDownRight className="w-3.5 h-3.5 text-[#B8860B]" />
                    {renamingId === sub.id ? (
                      renameInput
                    ) : (
                      <>
                        <span>{sub.name}</span>
                        <span className="text-[10px] text-[#6B7280] font-mono">/{sub.id}</span>
                      </>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setSeoFor(seoFor === sub.id ? null : sub.id)}
                      className="px-1.5 py-0.5 text-[9px] uppercase tracking-wider border border-[#EAE5D9] hover:border-[#B8860B] text-[#996515] rounded-xs"
                      title="Description and Google details for this sub-category's page"
                    >
                      SEO
                    </button>
                    <button
                      onClick={() => startRename(sub)}
                      className="p-1 border border-[#EAE5D9] hover:border-[#B8860B] text-[#996515] rounded-xs"
                      title="Rename"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => deleteCategory(sub, false)}
                      className="p-1 border border-[#EAE5D9] hover:border-red-500 text-red-700 rounded-xs"
                      title="Delete"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                {seoFor === sub.id && <SeoEditor category={sub} onSaved={() => { setSeoFor(null); refresh(); }} />}
              </React.Fragment>
              ))}
              {(cat.children ?? []).length === 0 && (
                <p className="text-[10px] text-[#6B7280] pl-2">No sub-categories yet.</p>
              )}

              {/* Add sub-category */}
              <form
                onSubmit={e => {
                  e.preventDefault();
                  addCategory(subInputs[cat.id] ?? '', cat.id);
                  setSubInputs(s => ({ ...s, [cat.id]: '' }));
                }}
                className="flex gap-2 pt-2"
              >
                <input
                  type="text"
                  value={subInputs[cat.id] ?? ''}
                  onChange={e => setSubInputs(s => ({ ...s, [cat.id]: e.target.value }))}
                  placeholder={`Add sub-category under ${cat.name}...`}
                  className="flex-1 bg-[#FBF9F5] border border-[#EAE5D9] text-xs p-2 rounded-xs focus:border-[#B8860B] focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 border border-[#B8860B]/60 text-[#996515] hover:text-[#B8860B] hover:border-[#B8860B] text-[10px] uppercase tracking-wider rounded-xs flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
              </form>
            </div>
          </div>
        ))}
        {categories.length === 0 && (
          <div className="p-10 text-center text-xs text-[#6B7280] border border-[#EAE5D9] rounded-xs">
            No categories yet — add one above, or run the setup init to seed the defaults.
          </div>
        )}
      </div>
    </div>
  );
};

/** The words above a category's product list, and what Google shows for it. */
const SeoEditor: React.FC<{ category: Category; onSaved: () => void }> = ({ category, onSaved }) => {
  const [form, setForm] = useState({
    description: category.description ?? '',
    seoTitle: category.seoTitle ?? '',
    seoDescription: category.seoDescription ?? '',
  });
  const [saving, setSaving] = useState(false);
  const field = 'w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2 rounded-xs text-xs focus:border-[#B8860B] focus:outline-none';
  const save = async () => {
    setSaving(true);
    try {
      await apiJson(`/api/categories/${category.id}`, { method: 'PUT', body: JSON.stringify(form) });
      toast.success('Saved');
      onSaved();
    } catch (err: any) {
      toast.error(err?.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="m-4 p-4 border border-[#B8860B]/30 bg-[#FFFDF8] rounded-xs space-y-3 text-xs">
      <p className="text-[10px] text-[#6B7280]">Page: alkaif.in/category/{category.id}</p>
      <div>
        <label className="text-[#996515] block mb-1">DESCRIPTION (shown above the products)</label>
        <textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className={field} />
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="text-[#996515] block mb-1">SEO TITLE ({form.seoTitle.length}/60)</label>
          <input value={form.seoTitle} onChange={e => setForm({ ...form, seoTitle: e.target.value })} placeholder={`${category.name} | AL-KAIF`} className={field} />
        </div>
        <div>
          <label className="text-[#996515] block mb-1">SEO DESCRIPTION ({form.seoDescription.length}/160)</label>
          <textarea rows={2} value={form.seoDescription} onChange={e => setForm({ ...form, seoDescription: e.target.value })} className={field} />
        </div>
      </div>
      <button onClick={save} disabled={saving} className="px-4 py-2 bg-[#B8860B] text-black font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] disabled:opacity-50">
        {saving ? 'Saving…' : 'Save'}
      </button>
    </div>
  );
};
