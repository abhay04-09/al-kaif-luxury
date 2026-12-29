import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus, Search, Edit2, Trash2, X, Upload, Package, Star,
  MoreHorizontal, Copy, SlidersHorizontal, ChevronLeft, ChevronRight,
  Globe, ChevronDown, Archive, ArchiveRestore, ImageOff,
} from 'lucide-react';
// Loaded only when opened: the Excel reader and writer are large.
const ImportProducts = React.lazy(() =>
  import('../components/ImportProducts').then(m => ({ default: m.ImportProducts }))
);
import { toast } from 'react-hot-toast';
import { apiFetch, apiJson } from '../api';
import { makeVariants } from '../lib/make-variants';
import { ColourEditor, ColourRow } from '../components/ColourEditor';
import { Product, Category } from '../types';
import { ExportButton } from '../components/ExportButton';
import { BulkActions } from '../components/BulkActions';
import { PriceCheck } from '../components/PriceCheck';
import { productColumns } from '../exports';
import { StockCell } from '../components/StockCell';

/** A counted piece with stock left, but not much of it. */
const isLowStock = (p: Product) =>
  p.stockQuantity !== null &&
  p.stockQuantity !== undefined &&
  p.stockQuantity > 0 &&
  p.stockQuantity <= (p.lowStockThreshold ?? 3);

const EMPTY_FORM: Partial<Product> = {
  name: '',
  subtitle: '',
  category: 'jewellery',
  subcategory: '',
  sku: '',
  sizes: [],
  colourName: '',
  colourGroup: '',
  colourHex: '',
  priceINR: 100000,
  mrpINR: null,
  stockQuantity: null,
  netQuantity: '',
  image: '',
  secondaryImages: [],
  description: '',
  inStock: true,
  featured: false,
  isNewArrival: false,
};

/**
 * Which band a price falls in.
 *
 * Mirrors what the API works out, so the form can show the band the moment a
 * price is typed instead of after a save. Thresholds are loaded from the panel
 * settings so the two cannot drift.
 */
function tierOf(
  priceINR: number,
  tiers: { classicUnder: number; premiumAbove: number }
): 'Classic' | 'Standard' | 'Premium' {
  if (priceINR < tiers.classicUnder) return 'Classic';
  if (priceINR > tiers.premiumAbove) return 'Premium';
  return 'Standard';
}

const TIER_STYLES: Record<string, string> = {
  Classic: 'border-[#1A73E8]/40 text-[#1A73E8]',
  Standard: 'border-[#B8860B]/50 text-[#996515]',
  Premium: 'border-[#B8860B]/60 text-[#B8860B]',
};

const TierBadge: React.FC<{ tier?: string }> = ({ tier }) =>
  tier ? (
    <span
      className={`inline-block text-[9px] uppercase tracking-wider px-1.5 py-0.5 border rounded-xs ${
        TIER_STYLES[tier] ?? TIER_STYLES.Standard
      }`}
    >
      {tier}
    </span>
  ) : null;

const SORT_OPTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'alpha', label: 'A → Z' },
  { value: 'price-high', label: 'Price: high to low' },
  { value: 'price-low', label: 'Price: low to high' },
] as const;
type SortOpt = (typeof SORT_OPTS)[number]['value'];

const PER_PAGE_OPTS = [10, 25, 50] as const;

/** "3 days ago" for recent uploads, an absolute date once that stops being useful. */
function relativeDate(iso?: string | null) {
  if (!iso) return '—';
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '—';

  const days = Math.floor((Date.now() - then.getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  return then.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Page buttons around the current page, with `null` standing in for a gap. */
function pageNumbers(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const pages = new Set([1, total, current, current - 1, current + 1]);
  const shown = [...pages].filter(n => n >= 1 && n <= total).sort((a, b) => a - b);

  return shown.flatMap((n, i) => (i > 0 && n - shown[i - 1] > 1 ? [null, n] : [n]));
}

function exactDate(iso?: string | null) {
  if (!iso) return 'Date unknown';
  const then = new Date(iso);
  return Number.isNaN(then.getTime()) ? 'Date unknown' : then.toLocaleString('en-IN');
}

function CharBar({ count, limit }: { count: number; limit: number }) {
  const pct = Math.min((count / limit) * 100, 100);
  const isOver = count > limit;
  const isWarn = count > limit * 0.85;
  return (
    <div className="space-y-1 mt-1.5">
      <div className="h-[3px] rounded-full bg-[#F0ECE4] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${isOver ? 'bg-red-500' : isWarn ? 'bg-amber-500' : 'bg-[#B8860B]'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-[10px]">
        <span className={count === 0 ? 'text-[#9CA3AF]' : isOver ? 'text-red-700' : isWarn ? 'text-amber-700' : 'text-[#6B7280]'}>
          {count} / {limit}
        </span>
        {isOver ? (
          <span className="text-red-700">{count - limit} over limit</span>
        ) : count > 0 ? (
          <span className="text-[#9CA3AF]">{limit - count} remaining</span>
        ) : null}
      </div>
    </div>
  );
}

function SkeletonRow() {
  return (
    <tr className="border-b border-[#EAE5D9]/60 animate-pulse">
      <td className="pl-4 py-4 w-8" />
      <td className="p-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xs bg-[#F0ECE4] shrink-0" />
          <div className="space-y-2">
            <div className="h-3.5 bg-[#F0ECE4] rounded w-40" />
            <div className="h-2.5 bg-[#F0ECE4] rounded w-24" />
          </div>
        </div>
      </td>
      <td className="p-4"><div className="h-5 bg-[#F0ECE4] rounded-full w-20" /></td>
      <td className="p-4"><div className="h-3.5 bg-[#F0ECE4] rounded w-20" /></td>
      <td className="p-4 hidden lg:table-cell"><div className="h-3.5 bg-[#F0ECE4] rounded w-16" /></td>
      <td className="p-4 hidden xl:table-cell"><div className="h-3.5 bg-[#F0ECE4] rounded w-20" /></td>
      <td className="p-4"><div className="h-5 bg-[#F0ECE4] rounded-full w-16" /></td>
      <td className="p-4"><div className="w-4 h-4 bg-[#F0ECE4] rounded-full ml-1" /></td>
      <td className="p-4"><div className="h-7 w-7 bg-[#F0ECE4] rounded-xs ml-auto" /></td>
    </tr>
  );
}

/** Renders the live catalogue, or the archive when `archived` is set. */
/** Words that name a colour or a shade. A group is a design, never a colour. */
const COLOUR_WORDS = new Set([
  'gold', 'golden', 'silver', 'rose', 'antique', 'platinum', 'copper', 'bronze', 'black', 'white', 'pearl', 'cream',
  'ivory', 'beige', 'red', 'ruby', 'maroon', 'wine', 'burgundy', 'pink', 'rani', 'magenta', 'peach', 'coral',
  'salmon', 'orange', 'rust', 'yellow', 'mustard', 'lemon', 'green', 'emerald', 'mint', 'olive', 'teal',
  'turquoise', 'blue', 'sky', 'navy', 'purple', 'violet', 'lavender', 'lilac', 'brown', 'grey', 'gray',
  'multi', 'colour', 'color', 'pastel', 'light', 'dark', 'deep', 'royal', 'baby', 'pale', 'soft',
]);

/** True when a group name is only colour words, e.g. "silver" or "light green". */
const looksLikeAColour = (group: string): boolean => {
  const words = group.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  return words.length > 0 && words.every(w => COLOUR_WORDS.has(w));
};

/**
 * The name for another colour of a piece.
 *
 * Shop names usually carry the colour in them ("GOLDEN PINK CRYSTAL BOW STUD"),
 * so the old colour's word is swapped for the new one, keeping the capitals the
 * shop uses. When the name does not mention its colour the new one is added on
 * the end — and the form is open, so the shop can still edit it.
 */
const nameForColour = (name: string, from: string, to: string): string => {
  if (!from.trim()) return `${name} - ${name === name.toUpperCase() ? to.toUpperCase() : to}`;
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const word = name === name.toUpperCase() ? to.toUpperCase() : to;
  const found = new RegExp(`\\b${escaped}\\b`, 'i');
  return found.test(name) ? name.replace(found, word) : `${name} - ${word}`;
};

export const ProductsPage: React.FC<{
  archived?: boolean;
  /** A product to open for editing as soon as the list has loaded. */
  openId?: string | null;
  onOpened?: () => void;
  /** Open a new product already placed in this collection. */
  newInCollection?: string | null;
  /** Open on one stock tab (from the dashboard), or 'new' to open an empty form. */
  initialFilter?: 'low' | 'out' | 'nophoto' | 'new' | null;
}> = ({ archived = false, openId = null, onOpened, newInCollection = null, initialFilter = null }) => {
  const [collections, setCollections] = useState<{ id: string; name: string; productIds?: string[] }[]>([]);
  // Products ticked for a bulk action. Kept across pages and filters.
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const toggleTick = (id: string) =>
    setTicked(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  const [importOpen, setImportOpen] = useState(false);
  useEffect(() => {
    if (archived) return;
    apiJson<{ id: string; name: string; productIds?: string[] }[]>('/api/admin/collections').then(setCollections).catch(() => {});
  }, [archived]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  // toolbar state
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in' | 'out' | 'low' | 'nophoto'>(
    initialFilter && initialFilter !== 'new' ? initialFilter : 'all'
  );
  const [tierFilter, setTierFilter] = useState<'all' | 'Classic' | 'Standard' | 'Premium'>('all');
  const [sortBy, setSortBy] = useState<SortOpt>('newest');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(10);

  // modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<Partial<Product>>(EMPTY_FORM);
  // Loaded, not hardcoded, so the form and the shop agree on where the bands sit.
  const [tiers, setTiers] = useState({ classicUnder: 299, premiumAbove: 1299 });
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [seoOpen, setSeoOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [sizeInput, setSizeInput] = useState('');
  // The colours being added in this form, each with its own photographs and
  // stock. They are created together when the form is saved.
  const [colourRows, setColourRows] = useState<ColourRow[]>([]);
  // Adding colours needs this piece's own colour name, which lives in the fold.
  useEffect(() => { if (colourRows.length > 0) setMoreOpen(true); }, [colourRows.length]);

  // Existing colour groups, each with one of its pieces, to pick from instead
  // of typing the name again.
  const colourGroups = useMemo(() => {
    const seen = new Map<string, string[]>();
    for (const p of products) {
      const g = (p.colourGroup ?? '').trim();
      if (!g) continue;
      seen.set(g, [...(seen.get(g) ?? []), p.colourName || p.name]);
    }
    return [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [products]);

  // Offered as suggestions so a group is joined by picking it, not by typing it
  // again and hoping it matches. A group spelled two ways is two groups.
  const colourNames = useMemo(
    () => [...new Set(products.map(p => (p.colourName ?? '').trim()).filter(Boolean))].sort(),
    [products]
  );

  const addSize = () => {
    const size = sizeInput.trim();
    if (!size) return;
    if ((form.sizes ?? []).includes(size)) {
      toast.error(`"${size}" is already listed`);
      return;
    }
    setForm(f => ({ ...f, sizes: [...(f.sizes ?? []), size] }));
    setSizeInput('');
  };

  // Row action menu. The table scrolls, which clips an absolutely positioned
  // menu, so it is pinned to the viewport from the button's own rectangle.
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Roughly 42px a row: Edit / Duplicate / Archive / Delete, minus one in the archive.
  const MENU_HEIGHT = archived ? 128 : 170;

  const openMenu = (id: string, button: HTMLElement) => {
    if (menuFor === id) {
      setMenuFor(null);
      return;
    }
    const rect = button.getBoundingClientRect();
    const flipUp = rect.bottom + MENU_HEIGHT > window.innerHeight - 12;
    setMenuPos({
      top: flipUp ? rect.top - MENU_HEIGHT - 6 : rect.bottom + 6,
      right: window.innerWidth - rect.right,
    });
    setMenuFor(id);
  };

  const refresh = async () => {
    try {
      // The panel's own list includes pieces still waiting for a photo.
      setProducts(await apiJson<Product[]>(archived ? '/api/products?archived=true' : '/api/admin/products'));
    } catch (err: any) {
      toast.error(err?.message || 'Could not load products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    apiJson<Category[]>('/api/categories').then(setCategories).catch(() => {});
    apiJson<typeof tiers>('/api/settings/tiers').then(setTiers).catch(() => {});
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuFor(null);
    };
    // Pinned to the viewport, so scrolling would leave it stranded.
    const dismiss = () => setMenuFor(null);
    document.addEventListener('mousedown', close);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, []);

  const selectedCategory = categories.find(c => c.id === form.category);
  const subOptions = selectedCategory?.children ?? [];

  // ── filtering / sorting / pagination ──
  const filtered = useMemo(() => {
    let list = [...products];
    if (tierFilter !== 'all') {
      list = list.filter(p => (p.priceTier ?? tierOf(p.priceINR, tiers)) === tierFilter);
    }
    if (stockFilter === 'in') list = list.filter(p => p.inStock);
    else if (stockFilter === 'out') list = list.filter(p => !p.inStock);
    else if (stockFilter === 'low') list = list.filter(p => isLowStock(p));
    else if (stockFilter === 'nophoto') list = list.filter(p => !p.image);
    if (categoryFilter !== 'all') list = list.filter(p => p.category === categoryFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        p => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q)
      );
    }
    const uploadedAt = (p: Product) => new Date(p.createdAt ?? 0).getTime() || 0;
    if (sortBy === 'newest') list.sort((a, b) => uploadedAt(b) - uploadedAt(a));
    if (sortBy === 'oldest') list.sort((a, b) => uploadedAt(a) - uploadedAt(b));
    if (sortBy === 'alpha') list.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === 'price-high') list.sort((a, b) => b.priceINR - a.priceINR);
    if (sortBy === 'price-low') list.sort((a, b) => a.priceINR - b.priceINR);
    return list;
  }, [products, search, categoryFilter, stockFilter, sortBy, tierFilter, tiers]);

  const stockCounts = useMemo(
    () => ({
      all: products.length,
      in: products.filter(p => p.inStock).length,
      out: products.filter(p => !p.inStock).length,
      low: products.filter(p => isLowStock(p)).length,
      nophoto: products.filter(p => !p.image).length,
    }),
    [products]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const pageSafe = Math.min(page, totalPages);
  const pageItems = filtered.slice((pageSafe - 1) * perPage, pageSafe * perPage);

  useEffect(() => { setPage(1); }, [search, categoryFilter, stockFilter, sortBy, perPage, tierFilter]);

  // ── actions ──
  const openAdd = () => {
    setEditing(null);
    setColourRows([]);
    setForm({ ...EMPTY_FORM, category: categories[0]?.id ?? 'jewellery', collectionIds: [] });
    setMoreOpen(false);
    setIsModalOpen(true);
  };

  // "Add Product" on the dashboard lands here.
  useEffect(() => {
    if (initialFilter !== 'new' || loading) return;
    openAdd();
    onOpened?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFilter, loading]);

  // "New product in this collection" on the Collections page lands here.
  useEffect(() => {
    if (!newInCollection || loading) return;
    setEditing(null);
    setColourRows([]);
    setForm({ ...EMPTY_FORM, category: categories[0]?.id ?? 'jewellery', collectionIds: [newInCollection] });
    setIsModalOpen(true);
    onOpened?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newInCollection, loading]);

  const openEdit = (p: Product) => {
    setEditing(p);
    setColourRows([]);
    setForm({ ...p, secondaryImages: p.secondaryImages ?? [] });
    setMoreOpen(Boolean(
      p.colourName || p.colourGroup ||
      p.specifications?.dimensions?.length || p.specifications?.dimensions?.height || p.specifications?.dimensions?.width ||
      p.seoTitle || p.seoDescription || p.seoKeywords
    ));
    setIsModalOpen(true);
    setMenuFor(null);
  };

  // Opened from a link ("Edit this product" on the storefront): once the list
  // is in, the form for that piece opens by itself.
  useEffect(() => {
    if (!openId || products.length === 0) return;
    const wanted = products.find(p => p.id === openId);
    if (wanted) openEdit(wanted);
    onOpened?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, products]);

  // The other colours of the piece being edited, found by their shared group.
  const siblings = useMemo(() => {
    const key = (form.colourGroup ?? '').trim().toLowerCase();
    if (!key || !editing) return [];
    return products.filter(x => (x.colourGroup ?? '').trim().toLowerCase() === key);
  }, [products, form.colourGroup, editing]);

  /** Takes a piece out of its colour group, so it no longer appears as a colour of the others. */
  const unlink = async (other: Product) => {
    if (!window.confirm(`Take "${other.name}" out of this colour group? It will stop showing as a colour of the others, and they will stop showing as colours of it.`)) return;
    try {
      await apiJson(`/api/products/${other.id}`, { method: 'PUT', body: JSON.stringify({ colourGroup: '' }) });
      if (editing && other.id === editing.id) setForm(f => ({ ...f, colourGroup: '' }));
      await refresh();
      toast.success('Taken out of the group');
    } catch (err: any) {
      toast.error(err?.message || 'Could not unlink');
    }
  };

  const jumpTo = (other: Product) => {
    const unchanged =
      editing &&
      JSON.stringify({ ...editing, secondaryImages: editing.secondaryImages ?? [] }) === JSON.stringify(form);
    if (!unchanged && !window.confirm('You have unsaved changes to this piece. Leave without saving them?')) return;
    openEdit(other);
  };

  /** True while a new design is being created colour by colour: the colours carry the photographs and stock. */
  const perColour = !editing && colourRows.length > 0;

  /**
   * Saves the colours chosen in the Colours box, each as its own product.
   *
   * They share one group name, made here, so the shop never types or retypes
   * one. If something fails part-way the colours already made are dropped from
   * the list and the group name is kept, so pressing Save again carries on
   * rather than making them twice.
   */
  const saveWithColours = async () => {
    const designName = String(form.name ?? '').trim();
    if (!designName) return void toast.error('Give the design a name first.');
    if (!(Number(form.priceINR) > 0)) return void toast.error('Enter the selling price first.');

    const seen = new Set<string>();
    for (const row of colourRows) {
      const key = row.name.trim().toLowerCase();
      if (!key) return void toast.error('Every colour needs a name.');
      if (seen.has(key)) return void toast.error(`${row.name} is in the list twice.`);
      seen.add(key);
      if (row.uploading) return void toast.error('Wait for the photographs to finish uploading.');
      if (row.images.length === 0) {
        return void toast.error(`Add a photograph of ${row.name} first, or the website would show a blank picture.`);
      }
      if (row.price !== '' && !(Number(row.price) > 0)) return void toast.error(`${row.name}: enter a valid price, or leave it empty.`);
      if (row.mrp !== '' && !(Number(row.mrp) > 0)) return void toast.error(`${row.name}: enter a valid MRP, or leave it empty.`);
      const price = row.price !== '' ? Number(row.price) : Number(form.priceINR);
      const mrp = row.mrp !== '' ? Number(row.mrp) : Number(form.mrpINR ?? 0);
      if (mrp > 0 && mrp <= price) return void toast.error(`${row.name}: the MRP must be higher than the price (${price}).`);
    }

    const mine = (form.colourName ?? '').trim();
    if (editing && !mine) return void toast.error('First give this piece its own colour name, in the COLOUR box above.');
    if (editing && seen.has(mine.toLowerCase())) return void toast.error(`${mine} is already this piece's colour.`);

    setIsSaving(true);
    const total = colourRows.length;
    let made = 0;
    try {
      const slug = designName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
      const group = (form.colourGroup ?? '').trim() || `${slug || 'design'}-${Math.random().toString(36).slice(2, 7)}`;
      // Remembered in the form, so a retry after a failure joins the same group.
      setForm(f => ({ ...f, colourGroup: group }));

      if (editing) {
        await apiJson(`/api/products/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...form, colourName: mine, colourGroup: group }),
        });
      }

      for (const row of [...colourRows]) {
        const body: Partial<Product> = {
          ...form,
          name: nameForColour(designName, editing ? mine : '', row.name.trim()),
          sku: '',
          colourName: row.name.trim(),
          colourHex: row.hex,
          colourGroup: group,
          image: row.images[0],
          secondaryImages: row.images.slice(1),
          stockQuantity: row.stock === '' ? null : Math.max(0, Math.floor(Number(row.stock))),
          inStock: true,
          priceINR: row.price !== '' ? Number(row.price) : Number(form.priceINR),
          mrpINR: row.mrp !== '' ? Number(row.mrp) : form.mrpINR ?? null,
        };
        for (const key of ['id', 'createdAt', 'archived', 'archivedAt', 'priceTier'] as const) {
          delete (body as any)[key];
        }
        await apiJson('/api/products', { method: 'POST', body: JSON.stringify(body) });
        made += 1;
        setColourRows(prev => prev.filter(r => r.key !== row.key));
      }

      await refresh();
      toast.success(
        editing
          ? `${made} colour${made === 1 ? '' : 's'} added to this design`
          : `${made} colour product${made === 1 ? '' : 's'} created and linked`
      );
      setColourRows([]);
      setIsModalOpen(false);
    } catch (err: any) {
      await refresh();
      toast.error(`${made} of ${total} colours saved. ${err?.message || 'Could not save the rest'} — fix it and press Save again to continue.`);
    } finally {
      setIsSaving(false);
    }
  };

  /** Changes one of length, height, width or the unit, keeping the rest of the specifications. */
  const setDimension = (patch: Record<string, string>) =>
    setForm(f => ({
      ...f,
      specifications: {
        ...(f.specifications ?? {}),
        dimensions: { ...(f.specifications?.dimensions ?? {}), ...patch },
      },
    }));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    // Colours chosen in the Colours box are made together.
    if (colourRows.length > 0) {
      await saveWithColours();
      return;
    }

    // Joining a colour group is the one thing here that can quietly put the
    // wrong pieces on a product page, so it is checked when it changes.
    const group = (form.colourGroup ?? '').trim().toLowerCase();
    const wasGroup = (editing?.colourGroup ?? '').trim().toLowerCase();
    if (group && group !== wasGroup) {
      if (looksLikeAColour(group) && !window.confirm(
        `"${form.colourGroup}" is a colour, not the name of a design.\n\n` +
        `Every piece anyone puts in a group called "${form.colourGroup}" will be shown as a colour of this one. ` +
        `To add colours properly, use the Colours box — it names the group for you.\n\n` +
        `Save with this group name anyway?`
      )) return;

      const mates = products.filter(
        x => x.id !== editing?.id && (x.colourGroup ?? '').trim().toLowerCase() === group
      );
      const differ = mates.filter(
        x => x.category !== form.category || (x.subcategory ?? '') !== (form.subcategory ?? '')
      );
      if (differ.length > 0 && !window.confirm(
        `The group "${form.colourGroup}" already holds ${mates.length} piece${mates.length === 1 ? '' : 's'}, ` +
        `${differ.length} of them a different kind of piece (for example "${differ[0].name}").\n\n` +
        `Joining would show them as colours of each other, and the website only links colours of the same kind of piece, ` +
        `so this link would not appear.\n\nSave anyway?`
      )) return;
    }

    setIsSaving(true);
    try {
      if (editing) {
        await apiJson(`/api/products/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
        toast.success('Product updated');
      } else {
        await apiJson('/api/products', { method: 'POST', body: JSON.stringify(form) });
        toast.success('Product created');
      }
      await refresh();
      setColourRows([]);
      setIsModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Could not save the product');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (p: Product) => {
    setMenuFor(null);
    if (!window.confirm(`Delete "${p.name}" permanently?`)) return;
    try {
      await apiJson(`/api/products/${p.id}`, { method: 'DELETE' });
      setProducts(prev => prev.filter(x => x.id !== p.id));
      toast.success('Product deleted');
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete the product');
    }
  };

  const handleArchive = async (p: Product, restore: boolean) => {
    setMenuFor(null);
    try {
      await apiJson(`/api/products/${p.id}/archive`, {
        method: 'PUT',
        body: JSON.stringify({ archived: !restore }),
      });
      // The row belongs to the other list now, so drop it from this one.
      setProducts(prev => prev.filter(x => x.id !== p.id));
      toast.success(restore ? `"${p.name}" restored to the catalogue` : `"${p.name}" archived`);
    } catch (err: any) {
      toast.error(err?.message || 'Could not update the product');
    }
  };

  const handleDuplicate = async (p: Product) => {
    setMenuFor(null);
    try {
      const copy: Partial<Product> = { ...p, name: `${p.name} (Copy)`, sku: '' };
      delete (copy as any).id;
      await apiJson('/api/products', { method: 'POST', body: JSON.stringify(copy) });
      await refresh();
      toast.success('Product duplicated');
    } catch (err: any) {
      toast.error(err?.message || 'Could not duplicate the product');
    }
  };

  const toggleFeatured = async (p: Product) => {
    const next = !p.featured;
    setProducts(prev => prev.map(x => (x.id === p.id ? { ...x, featured: next } : x)));
    try {
      await apiJson(`/api/products/${p.id}`, { method: 'PUT', body: JSON.stringify({ featured: next }) });
    } catch (err: any) {
      setProducts(prev => prev.map(x => (x.id === p.id ? { ...x, featured: !next } : x)));
      toast.error(err?.message || 'Could not update featured');
    }
  };

  const uploadImage = async (file: File): Promise<string | null> => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiFetch('/api/uploads', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data?.error || 'Upload failed');
      return null;
    }
    // The storefront serves its own resized photographs, so the smaller copies
    // are made here, as the piece is uploaded. Failing to make them costs a
    // little bandwidth, never the upload itself.
    await makeVariants(file, data.url as string);
    return data.url as string;
  };

  const handleMainUpload = async (file: File) => {
    setIsUploading(true);
    const url = await uploadImage(file);
    if (url) setForm(f => ({ ...f, image: url }));
    setIsUploading(false);
  };

  const handleGalleryUpload = async (files: FileList | File[]) => {
    setIsUploading(true);
    for (const file of Array.from(files)) {
      const url = await uploadImage(file);
      if (url) setForm(f => ({ ...f, secondaryImages: [...(f.secondaryImages ?? []), url] }));
    }
    setIsUploading(false);
  };

  /** Pasted or dropped images fill the main slot first, then the gallery. */
  const handleDroppedImages = async (files: File[]) => {
    const images = files.filter(file => file.type.startsWith('image/'));
    if (images.length === 0) return;

    setIsUploading(true);
    let [first, ...rest] = images;

    if (!form.image) {
      const url = await uploadImage(first);
      if (url) {
        setForm(f => ({ ...f, image: url }));
        toast.success('Main image added');
      }
    } else {
      rest = images;
    }

    for (const file of rest) {
      const url = await uploadImage(file);
      if (url) {
        setForm(f => ({ ...f, secondaryImages: [...(f.secondaryImages ?? []), url] }));
        toast.success('Added to gallery');
      }
    }
    setIsUploading(false);
  };

  // Ctrl+V anywhere in the open product form uploads a copied image.
  useEffect(() => {
    if (!isModalOpen) return;

    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.items ?? [])
        .filter(item => item.kind === 'file' && item.type.startsWith('image/'))
        .map(item => item.getAsFile())
        .filter((file): file is File => file !== null);

      if (files.length > 0) {
        event.preventDefault();
        handleDroppedImages(files);
      }
    };

    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [isModalOpen, form.image]);

  const categoryName = (id: string) => categories.find(c => c.id === id)?.name ?? id;

  // ── render ──
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl text-gold-gradient uppercase">
            {archived ? 'Archived' : 'Products'}
          </h1>
          <p className="text-[11px] text-[#6B7280] mt-1">
            {loading
              ? 'Loading…'
              : archived
                ? `${filtered.length} of ${products.length} archived — hidden from the shop`
                : `${filtered.length} of ${products.length} pieces`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <ExportButton
          rows={filtered}
          columns={productColumns}
          filename={archived ? 'al-kaif-archived-products' : 'al-kaif-products'}
          label="Export"
        />
        {!archived && (
          <button
            onClick={() => setImportOpen(true)}
            className="px-4 py-2.5 border border-[#B8860B] text-[#996515] text-xs font-semibold uppercase tracking-wider rounded-xs hover:bg-[#FBF5E6] flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            Import Excel
          </button>
        )}
        {!archived && (
          <button
            onClick={openAdd}
            className="px-4 py-2.5 bg-[#B8860B] text-black text-xs font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        )}
        </div>
      </div>

      {/* Stock status tabs */}
      <div className="flex flex-wrap gap-2">
        {([
          { id: 'all', label: 'All' },
          { id: 'in', label: 'In stock' },
          { id: 'low', label: 'Running low' },
          { id: 'out', label: 'Out of stock' },
          // Hidden from the website until a photo is added.
          ...(archived ? [] : [{ id: 'nophoto', label: 'No photo' }] as const),
        ] as const).map(tab => {
          const active = stockFilter === tab.id;
          const count = stockCounts[tab.id];
          return (
            <button
              key={tab.id}
              onClick={() => setStockFilter(tab.id)}
              className={`px-3.5 py-2 text-xs uppercase tracking-wider rounded-xs border transition-colors flex items-center gap-2 ${
                active
                  ? 'bg-[#B8860B] border-[#B8860B] text-black font-semibold'
                  : 'bg-[#FFFFFF] border-[#EAE5D9] text-[#996515] hover:border-[#B8860B]'
              }`}
            >
              {tab.label}
              <span
                className={`px-1.5 py-px text-[10px] rounded-full ${
                  active
                    ? 'bg-black/20 text-black'
                    : tab.id === 'out' && count > 0
                      ? 'bg-red-500/15 text-red-700'
                      : 'bg-[#F0ECE4] text-[#6B7280]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-52">
          <Search className="w-4 h-4 text-[#B8860B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, SKU or subtitle..."
            className="w-full bg-[#FFFFFF] border border-[#EAE5D9] text-xs p-2.5 pl-9 rounded-xs focus:border-[#B8860B] focus:outline-none"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#18181B]">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
          className="bg-[#FFFFFF] border border-[#EAE5D9] text-xs text-[#996515] p-2.5 rounded-xs focus:outline-none"
        >
          <option value="all">All categories</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <select
          value={tierFilter}
          onChange={e => setTierFilter(e.target.value as typeof tierFilter)}
          className="bg-[#FFFFFF] border border-[#EAE5D9] text-xs text-[#996515] p-2.5 rounded-xs focus:outline-none"
        >
          <option value="all">All sections</option>
          <option value="Classic">Classic — under ₹{tiers.classicUnder}</option>
          <option value="Standard">Standard — ₹{tiers.classicUnder}–₹{tiers.premiumAbove}</option>
          <option value="Premium">Premium — above ₹{tiers.premiumAbove}</option>
        </select>

        <div className="flex items-center gap-2 bg-[#FFFFFF] border border-[#EAE5D9] px-3 py-2.5 rounded-xs">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#B8860B]" />
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as SortOpt)}
            className="bg-transparent text-xs text-[#996515] focus:outline-none cursor-pointer"
          >
            {SORT_OPTS.map(o => <option key={o.value} value={o.value} className="bg-[#FFFFFF]">{o.label}</option>)}
          </select>
        </div>
      </div>

      {ticked.size > 0 && (
        <BulkActions
          selected={products.filter(p => ticked.has(p.id))}
          archived={archived}
          collections={collections}
          categories={categories}
          onClear={() => setTicked(new Set())}
          onDone={async () => {
            setTicked(new Set());
            await refresh();
            if (!archived) apiJson<typeof collections>('/api/admin/collections').then(setCollections).catch(() => {});
          }}
        />
      )}
      {ticked.size > 0 && (
        <div className="flex gap-3 text-[11px] text-[#6B7280]">
          <button className="underline hover:text-[#18181B]" onClick={() => setTicked(new Set(filtered.map(p => p.id)))}>
            Tick all {filtered.length} matching the filters
          </button>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto border border-[#EAE5D9] rounded-xs">
        <table className="w-full text-xs text-left">
          <thead className="bg-[#FFFFFF] text-[#996515] uppercase tracking-wider border-b border-[#EAE5D9]">
            <tr>
              <th className="pl-4 py-4 w-8">
                <input
                  type="checkbox"
                  aria-label="Tick every product on this page"
                  className="accent-[#B8860B]"
                  checked={pageItems.length > 0 && pageItems.every(p => ticked.has(p.id))}
                  onChange={e => setTicked(prev => {
                    const next = new Set(prev);
                    pageItems.forEach(p => (e.target.checked ? next.add(p.id) : next.delete(p.id)));
                    return next;
                  })}
                />
              </th>
              <th className="p-4">Product</th>
              <th className="p-4">Category</th>
              <th className="p-4">Price (INR)</th>
              <th className="p-4 hidden lg:table-cell">SKU</th>
              <th className="p-4 hidden xl:table-cell">Added</th>
              <th className="p-4">Status</th>
              <th className="p-4">Featured</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE5D9] bg-[#FBF9F5]">
            {loading && Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}

            {!loading && pageItems.length === 0 && (
              <tr>
                <td colSpan={9}>
                  <div className="flex flex-col items-center justify-center py-16 gap-3">
                    <div className="w-14 h-14 rounded-xs bg-[#FFFFFF] border border-[#EAE5D9] flex items-center justify-center">
                      {search || categoryFilter !== 'all' || stockFilter !== 'all'
                        ? <Search className="w-6 h-6 text-[#6B7280]" />
                        : archived
                          ? <Archive className="w-6 h-6 text-[#6B7280]" />
                          : <Package className="w-6 h-6 text-[#6B7280]" />}
                    </div>
                    <p className="text-[#18181B] font-medium">
                      {search
                        ? `No results for "${search}"`
                        : stockFilter === 'out'
                          ? 'Nothing is out of stock'
                          : stockFilter === 'in'
                            ? 'Nothing is in stock'
                            : categoryFilter !== 'all'
                              ? 'No products in this category'
                              : archived
                                ? 'Nothing archived'
                                : 'No products yet'}
                    </p>
                    <p className="text-[#6B7280] text-[11px]">
                      {search || categoryFilter !== 'all' || stockFilter !== 'all'
                        ? 'Try different keywords or clear the filters.'
                        : archived
                          ? 'Archived pieces are hidden from the shop but kept here, and can be restored any time.'
                          : 'Start building your luxury catalogue.'}
                    </p>
                    {!archived && !search && categoryFilter === 'all' && stockFilter === 'all' && (
                      <button onClick={openAdd} className="mt-1 px-4 py-2 bg-[#B8860B] text-black rounded-xs font-semibold flex items-center gap-2 hover:bg-[#D19A1C]">
                        <Plus className="w-3.5 h-3.5" /> Add first product
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}

            {!loading && pageItems.map(p => (
              <tr key={p.id} className={`hover:bg-[#FFFFFF]/60 group ${ticked.has(p.id) ? 'bg-[#FFFBF0]' : ''}`}>
                <td className="pl-4 py-4 w-8">
                  <input
                    type="checkbox"
                    aria-label={`Tick ${p.name}`}
                    className="accent-[#B8860B]"
                    checked={ticked.has(p.id)}
                    onChange={() => toggleTick(p.id)}
                  />
                </td>
                <td className="p-4">
                  <div className="flex items-center gap-3">
                    {p.image ? (
                      <img src={p.image} alt={p.name} className="w-11 h-11 object-cover rounded-xs border border-[#EAE5D9]" />
                    ) : (
                      <span className="w-11 h-11 shrink-0 rounded-xs border border-dashed border-[#D8D2C4] flex items-center justify-center">
                        <ImageOff className="w-4 h-4 text-[#9CA3AF]" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <span className="font-serif text-[#18181B] block">{p.name}</span>
                      {!p.image && !archived && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 text-[9px] uppercase tracking-wider rounded-xs bg-amber-50 text-amber-800 border border-amber-500/30">
                          No photo — hidden from the website
                        </span>
                      )}
                      <span className="text-[10px] text-[#6B7280]">{p.subtitle}</span>
                      {(p.sizes ?? []).length > 0 && (
                        <span className="flex flex-wrap gap-1 mt-1.5">
                          {(p.sizes ?? []).map(size => (
                            <span
                              key={size}
                              className="px-1.5 py-px bg-[#B8860B]/10 border border-[#B8860B]/30 text-[#996515] text-[9px] uppercase tracking-wider rounded-xs"
                            >
                              {size}
                            </span>
                          ))}
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td className="p-4">
                  <span className="text-[#996515]">{categoryName(p.category)}</span>
                  {p.subcategory && (
                    <span className="block text-[10px] text-[#6B7280]">↳ {categoryName(p.subcategory)}</span>
                  )}
                </td>
                <td className="p-4 font-mono text-[#B8860B]">
                  ₹{p.priceINR.toLocaleString('en-IN')}
                  <span className="block mt-1">
                    <TierBadge tier={p.priceTier ?? tierOf(p.priceINR, tiers)} />
                  </span>
                  {p.mrpINR && p.mrpINR > p.priceINR ? (
                    <span className="block text-[10px] text-[#6B7280]">
                      <span className="line-through">₹{p.mrpINR.toLocaleString('en-IN')}</span>
                      <span className="ml-1.5 text-[#996515]">
                        {Math.round(((p.mrpINR - p.priceINR) / p.mrpINR) * 100)}% off
                      </span>
                    </span>
                  ) : null}
                </td>
                <td className="p-4 font-mono text-[#6B7280] hidden lg:table-cell">{p.sku || '—'}</td>
                <td className="p-4 hidden xl:table-cell text-[#6B7280] whitespace-nowrap" title={exactDate(p.createdAt)}>
                  {relativeDate(p.createdAt)}
                </td>
                <td className="p-4">
                  <StockCell
                    product={p}
                    onChange={patch =>
                      setProducts(prev => prev.map(x => (x.id === p.id ? { ...x, ...patch } : x)))
                    }
                  />
                </td>
                <td className="p-4">
                  <button
                    onClick={() => toggleFeatured(p)}
                    title={p.featured ? 'Remove from featured' : 'Mark as featured'}
                    className="p-1 cursor-pointer"
                  >
                    <Star className={`w-4 h-4 transition-colors ${p.featured ? 'text-[#B8860B] fill-[#B8860B]' : 'text-[#9CA3AF] hover:text-[#B8860B]'}`} />
                  </button>
                </td>
                <td className="p-4 text-right">
                  <button
                    onClick={e => openMenu(p.id, e.currentTarget)}
                    aria-label={`Actions for ${p.name}`}
                    className="p-1.5 border border-[#EAE5D9] hover:border-[#B8860B] text-[#996515] rounded-xs"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                  {menuFor === p.id && (
                    <div
                      ref={menuRef}
                      style={{ top: menuPos.top, right: menuPos.right }}
                      className="fixed z-50 w-40 bg-[#FFFFFF] border border-[#B8860B]/50 rounded-xs shadow-2xl text-left overflow-hidden"
                    >
                      <button onClick={() => openEdit(p)} className="w-full px-4 py-2.5 text-left hover:bg-[#D19A1C]/10 flex items-center gap-2 text-[#18181B]">
                        <Edit2 className="w-3.5 h-3.5 text-[#996515]" /> Edit
                      </button>
                      {archived ? (
                        <button onClick={() => handleArchive(p, true)} className="w-full px-4 py-2.5 text-left hover:bg-[#D19A1C]/10 flex items-center gap-2 text-[#18181B]">
                          <ArchiveRestore className="w-3.5 h-3.5 text-[#996515]" /> Restore
                        </button>
                      ) : (
                        <>
                          <button onClick={() => handleDuplicate(p)} className="w-full px-4 py-2.5 text-left hover:bg-[#D19A1C]/10 flex items-center gap-2 text-[#18181B]">
                            <Copy className="w-3.5 h-3.5 text-[#996515]" /> Duplicate
                          </button>
                          <button onClick={() => handleArchive(p, false)} className="w-full px-4 py-2.5 text-left hover:bg-[#D19A1C]/10 flex items-center gap-2 text-[#18181B]">
                            <Archive className="w-3.5 h-3.5 text-[#996515]" /> Archive
                          </button>
                        </>
                      )}
                      <button onClick={() => handleDelete(p)} className="w-full px-4 py-2.5 text-left hover:bg-red-50 flex items-center gap-2 text-red-700 border-t border-[#EAE5D9]">
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {!loading && filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B7280]">
          <div className="flex items-center gap-3">
            <span>
              Showing {(pageSafe - 1) * perPage + 1}–{Math.min(pageSafe * perPage, filtered.length)} of {filtered.length}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="text-[10px] uppercase tracking-wider">Per page</span>
              <select
                value={perPage}
                onChange={e => setPerPage(Number(e.target.value))}
                className="bg-[#FFFFFF] border border-[#EAE5D9] text-[#996515] px-2 py-1 rounded-xs focus:outline-none focus:border-[#B8860B] cursor-pointer"
              >
                {PER_PAGE_OPTS.map(n => <option key={n} value={n} className="bg-[#FFFFFF]">{n}</option>)}
              </select>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={pageSafe === 1}
              aria-label="Previous page"
              className="p-2 border border-[#EAE5D9] rounded-xs hover:border-[#B8860B] disabled:opacity-30 disabled:hover:border-[#EAE5D9]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {pageNumbers(pageSafe, totalPages).map((n, i) =>
              n === null ? (
                <span key={`gap-${i}`} className="px-1.5 text-[#9CA3AF]">…</span>
              ) : (
                <button
                  key={n}
                  onClick={() => setPage(n)}
                  aria-current={n === pageSafe ? 'page' : undefined}
                  className={`min-w-8 px-2.5 py-1.5 border rounded-xs transition-colors ${
                    n === pageSafe
                      ? 'bg-[#B8860B] border-[#B8860B] text-black font-semibold'
                      : 'bg-[#FFFFFF] border-[#EAE5D9] text-[#996515] hover:border-[#B8860B]'
                  }`}
                >
                  {n}
                </button>
              )
            )}

            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={pageSafe === totalPages}
              aria-label="Next page"
              className="p-2 border border-[#EAE5D9] rounded-xs hover:border-[#B8860B] disabled:opacity-30 disabled:hover:border-[#EAE5D9]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Add / Edit modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-md">
          <div className="bg-[#FFFFFF] border border-[#B8860B] p-8 max-w-3xl w-full rounded-sm space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-3 border-b border-[#EAE5D9]">
              <h3 className="font-serif text-xl text-gold-gradient uppercase">
                {editing ? 'Edit Product' : 'Add Product'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-[#6B7280] hover:text-[#18181B]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[#996515] block mb-1">NAME *</label>
                  <input
                    type="text" required value={form.name || ''}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                    className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[#996515] block mb-1">SUBTITLE / MATERIALS</label>
                  <input
                    type="text" value={form.subtitle || ''}
                    onChange={e => setForm({ ...form, subtitle: e.target.value })}
                    className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[#996515] block mb-1">SKU / PRODUCT CODE</label>
                <input
                  type="text"
                  value={form.sku ?? ''}
                  onChange={e => setForm({ ...form, sku: e.target.value })}
                  placeholder="e.g. ALK-EAR-001 — leave blank to generate one automatically"
                  className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs font-mono focus:border-[#B8860B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[#996515] block mb-1">CATEGORY</label>
                  <select
                    value={form.category}
                    onChange={e => setForm({ ...form, category: e.target.value, subcategory: '' })}
                    className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs text-[#18181B]"
                  >
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    {categories.length === 0 && <option value="jewellery">Jewellery</option>}
                  </select>
                </div>
                <div>
                  <label className="text-[#996515] block mb-1">SUB-CATEGORY{subOptions.length > 0 ? ' *' : ''}</label>
                  <select
                    value={form.subcategory ?? ''}
                    onChange={e => setForm({ ...form, subcategory: e.target.value })}
                    disabled={subOptions.length === 0}
                    required={subOptions.length > 0}
                    className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs text-[#18181B] disabled:opacity-50"
                  >
                    <option value="">{subOptions.length > 0 ? 'Choose one…' : '— None —'}</option>
                    {subOptions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              </div>

              {/* Where the piece is shown. It is still one product with one
                  stock count, whatever number of collections it is in. */}
              {collections.length > 0 && (
                <div>
                  <label className="text-[#996515] block mb-1">COLLECTIONS</label>
                  <div className="flex flex-wrap gap-1.5">
                    {collections.map(k => {
                      const on = (form.collectionIds ?? []).includes(k.id);
                      return (
                        <button
                          type="button"
                          key={k.id}
                          onClick={() =>
                            setForm(f => ({
                              ...f,
                              collectionIds: on
                                ? (f.collectionIds ?? []).filter(id => id !== k.id)
                                : [...(f.collectionIds ?? []), k.id],
                            }))
                          }
                          className={`px-2.5 py-1 text-[11px] rounded-xs border transition-colors duration-150 ${
                            on ? 'bg-[#B8860B] border-[#B8860B] text-black' : 'bg-[#FBF9F5] border-[#EAE5D9] text-[#4B5563] hover:border-[#B8860B]'
                          }`}
                        >
                          {k.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Two prices: what the client pays, and what it is struck through
                  from. The second is optional — a piece with no MRP is simply
                  shown at its price, with no strikethrough and no badge. */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[#996515] block mb-1">SELLING PRICE (INR) *</label>
                  <input
                    type="number" required value={form.priceINR ?? ''}
                    onChange={e => setForm({ ...form, priceINR: Number(e.target.value) })}
                    className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] text-[#6B7280]">What the client is charged. GST included.</p>
                  {/* The band follows the price by itself; there is nothing to
                      choose, and nothing that can be set to disagree with it. */}
                  {form.priceINR ? (
                    <p className="mt-2 flex items-center gap-2 text-[10px] text-[#6B7280]">
                      Section:
                      <TierBadge tier={tierOf(Number(form.priceINR), tiers)} />
                      <span className="opacity-70">set automatically</span>
                    </p>
                  ) : null}
                </div>
                <div>
                  <label className="text-[#996515] block mb-1">MRP (INR)</label>
                  <input
                    type="number" value={form.mrpINR ?? ''}
                    placeholder="Leave blank — no discount"
                    onChange={e =>
                      setForm({
                        ...form,
                        mrpINR: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs placeholder:text-[#6B7280]/50 focus:border-[#B8860B] focus:outline-none"
                  />
                  {form.mrpINR && form.priceINR && form.mrpINR > form.priceINR ? (
                    <p className="mt-1 text-[10px] text-[#996515]">
                      Shows as <span className="line-through">₹{form.mrpINR.toLocaleString('en-IN')}</span>{' '}
                      and a {Math.round(((form.mrpINR - form.priceINR) / form.mrpINR) * 100)}% OFF badge.
                    </p>
                  ) : form.mrpINR ? (
                    <p className="mt-1 text-[10px] text-red-700">
                      The MRP must be higher than the selling price.
                    </p>
                  ) : (
                    <p className="mt-1 text-[10px] text-[#6B7280]">Struck through on the storefront.</p>
                  )}
                </div>
              </div>

              <PriceCheck
                productId={editing?.id}
                priceINR={Number(form.priceINR) || 0}
                mrpINR={form.mrpINR}
                category={form.category ?? ''}
                subcategory={form.subcategory || undefined}
                subcategoryName={subOptions.find(s => s.id === form.subcategory)?.name}
                tier={tierOf(Number(form.priceINR) || 0, tiers)}
              />

              {/* Sizes: in the main form, not under More details, so it is always in sight. */}
              <div>
                <label className="text-[#996515] block mb-1">SIZE OPTIONS</label>
                <div className="flex flex-wrap items-center gap-2">
                  {(form.sizes ?? []).map((size, i) => (
                    <span
                      key={`${size}-${i}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#B8860B]/15 border border-[#B8860B]/50 text-[#B8860B] rounded-xs"
                    >
                      {size}
                      <button
                        type="button"
                        title={`Remove size ${size}`}
                        onClick={() => setForm(f => ({ ...f, sizes: (f.sizes ?? []).filter((_, j) => j !== i) }))}
                        className="text-[#996515] hover:text-red-700"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={sizeInput}
                    onChange={e => setSizeInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addSize();
                      }
                    }}
                    placeholder="Type a size and press Enter"
                    className="flex-1 min-w-44 bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addSize}
                    className="px-3 py-2.5 border border-[#B8860B]/60 text-[#996515] hover:text-[#B8860B] hover:border-[#B8860B] rounded-xs uppercase tracking-wider text-[10px]"
                  >
                    Add
                  </button>
                </div>
                <p className="mt-1.5 text-[10px] text-[#6B7280]">
                  Customers pick one of these on the product page, and their choice appears on the order.
                  Leave empty if the piece has no sizes.
                </p>
              </div>

              {/* Quantity. Two different things that both get called that:
                  how many are on the shelf, and what is in each box. */}
              <div className="grid grid-cols-2 gap-4">
                {!perColour && (
                <div>
                  <label className="text-[#996515] block mb-1">STOCK QUANTITY</label>
                  <input
                    type="number"
                    min={0}
                    value={form.stockQuantity ?? ''}
                    placeholder="Leave blank — not counted"
                    onChange={e =>
                      setForm({
                        ...form,
                        stockQuantity: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs placeholder:text-[#6B7280]/50 focus:border-[#B8860B] focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] text-[#6B7280]">
                    {form.stockQuantity === null || form.stockQuantity === undefined
                      ? 'Not counted: sells until you mark it out of stock.'
                      : form.stockQuantity === 0
                        ? 'Shows as sold out.'
                        : `Shown to customers; "only ${form.stockQuantity} left" at ${form.lowStockThreshold ?? 3} or fewer.`}
                  </p>
                </div>
                )}
                <div>
                  <label className="text-[#996515] block mb-1">NET QUANTITY</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.netQuantity ?? ''}
                    placeholder="1 pair · Set of 4 · 50 ml"
                    onChange={e => setForm({ ...form, netQuantity: e.target.value })}
                    className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs placeholder:text-[#6B7280]/50 focus:border-[#B8860B] focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] text-[#6B7280]">
                    What is in the box. Listings are required to state it.
                  </p>
                </div>
              </div>

              <ColourEditor
                rows={colourRows}
                setRows={setColourRows}
                existing={siblings}
                editingId={editing?.id ?? null}
                ownColour={(form.colourName ?? '').trim()}
                basePrice={Number(form.priceINR) || undefined}
                baseMrp={form.mrpINR ?? null}
                uploadImage={uploadImage}
                onJump={jumpTo}
                onUnlink={unlink}
              />

              {!perColour && (
              <>
              {/* Main image */}
              <div>
                <label className="text-[#996515] block mb-1">MAIN IMAGE</label>
                <div className="flex items-start gap-4">
                  {form.image && (
                    <div className="relative shrink-0">
                      <img
                        src={form.image}
                        alt="Main product"
                        className="w-36 h-36 object-cover rounded-xs border border-[#EAE5D9]"
                      />
                      <button
                        type="button"
                        onClick={() => setForm(f => ({ ...f, image: '' }))}
                        title="Remove main image"
                        className="absolute -top-2 -right-2 w-6 h-6 bg-red-600 hover:bg-red-500 text-white rounded-full flex items-center justify-center shadow-lg"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <label
                    onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={e => {
                      e.preventDefault();
                      setIsDragging(false);
                      handleDroppedImages(Array.from(e.dataTransfer.files));
                    }}
                    className={`flex-1 self-stretch min-h-36 flex flex-col items-center justify-center gap-1 p-4 border border-dashed rounded-xs cursor-pointer transition-colors ${
                      isDragging ? 'border-[#B8860B] bg-[#B8860B]/10 text-[#B8860B]' : 'border-[#B8860B]/60 hover:border-[#B8860B] text-[#996515]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Upload className="w-4 h-4" />
                      <span>{isUploading ? 'UPLOADING…' : 'Upload photo'}</span>
                    </span>
                    <span className="text-[10px] text-[#6B7280]">
                      or drag an image here, or press Ctrl+V to paste
                    </span>
                    <input
                      type="file" accept="image/*" className="hidden" disabled={isUploading}
                      onChange={e => { const f = e.target.files?.[0]; if (f) handleMainUpload(f); }}
                    />
                  </label>
                </div>
                <input
                  type="text" placeholder="...or paste an image URL" value={form.image || ''}
                  onChange={e => setForm({ ...form, image: e.target.value })}
                  className="w-full mt-2 bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs font-mono text-[10px]"
                />
              </div>

              {/* Gallery */}
              <div>
                <label className="text-[#996515] block mb-1">GALLERY IMAGES</label>
                <div className="flex flex-wrap gap-3">
                  {(form.secondaryImages ?? []).map((url, i) => (
                    <div key={i} className="relative">
                      <img
                        src={url}
                        alt={`Gallery ${i + 1}`}
                        className="w-24 h-24 object-cover rounded-xs border border-[#EAE5D9]"
                      />
                      <button
                        type="button"
                        onClick={() => setForm(f => ({ ...f, secondaryImages: (f.secondaryImages ?? []).filter((_, j) => j !== i) }))}
                        title="Remove this image"
                        className="absolute -top-2 -right-2 w-6 h-6 bg-red-600 hover:bg-red-500 text-white rounded-full flex items-center justify-center shadow-lg"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <label
                    onDragOver={e => e.preventDefault()}
                    onDrop={e => {
                      e.preventDefault();
                      handleGalleryUpload(Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/')));
                    }}
                    className="w-24 h-24 flex flex-col items-center justify-center gap-1 border border-dashed border-[#B8860B]/60 rounded-xs cursor-pointer hover:border-[#B8860B] text-[#996515]"
                    title="Click, drop images here, or paste with Ctrl+V"
                  >
                    <Plus className="w-5 h-5" />
                    <span className="text-[9px] uppercase tracking-wider">Add</span>
                    <input
                      type="file" accept="image/*" multiple className="hidden" disabled={isUploading}
                      onChange={e => { if (e.target.files?.length) handleGalleryUpload(e.target.files); }}
                    />
                  </label>
                </div>
                <p className="mt-1.5 text-[10px] text-[#6B7280]">
                  Drop several images at once, or paste with Ctrl+V.
                </p>
              </div>
              </>
              )}

              <div>
                <label className="text-[#996515] block mb-1">DESCRIPTION</label>
                <textarea
                  rows={3} value={form.description || ''}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                  className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                />
              </div>

              {/* SEO section */}
              {/* Everything a piece can do without. Opens by itself when the product
                  already uses any of it, so nothing filled in is ever hidden. */}
              <div className="border border-[#EAE5D9] rounded-xs">
                <button
                  type="button"
                  onClick={() => setMoreOpen(o => !o)}
                  className="w-full flex items-center justify-between p-3 text-[#996515] hover:text-[#B8860B]"
                >
                  <span className="uppercase tracking-wider">
                    More details
                    <span className="ml-2 normal-case tracking-normal text-[10px] text-[#6B7280]">
                      colour, measurements, Google listing. Optional.
                    </span>
                  </span>
                  <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${moreOpen ? 'rotate-180' : ''}`} />
                </button>
                {moreOpen && (
                  <div className="p-4 pt-3 space-y-4 border-t border-[#EAE5D9]">
              {/* Colour, and the thread to the same design in other colours */}
              {!perColour && (
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[#996515] block mb-1">COLOUR</label>
                  <input
                    type="text"
                    list="colour-names"
                    value={form.colourName ?? ''}
                    onChange={e => setForm(f => ({ ...f, colourName: e.target.value }))}
                    placeholder="Rose Gold"
                    className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                  />
                  <datalist id="colour-names">
                    {colourNames.map(c => <option key={c} value={c} />)}
                  </datalist>
                  <p className="mt-1.5 text-[10px] text-[#6B7280]">
                    What this one is called. Leave empty if the piece has only one colour.
                  </p>

                  {/* The dot on the product page. Left on automatic it is worked out
                      from the name above; picking a shade here is exact, and is the
                      way to be sure for a name the website has never heard of. */}
                  <div className="mt-3 flex items-center gap-3">
                    <span
                      className="w-7 h-7 rounded-full border border-[#EAE5D9] shrink-0"
                      style={{ background: form.colourHex || '#B9B2A4' }}
                      title={form.colourHex ? form.colourHex : 'Automatic'}
                    />
                    {form.colourHex ? (
                      <>
                        <input
                          type="color"
                          value={form.colourHex}
                          onChange={e => setForm(f => ({ ...f, colourHex: e.target.value.toUpperCase() }))}
                          className="h-8 w-12 p-0 border border-[#EAE5D9] rounded-xs bg-transparent cursor-pointer"
                          aria-label="Swatch colour"
                        />
                        <button
                          type="button"
                          onClick={() => setForm(f => ({ ...f, colourHex: '' }))}
                          className="text-[10px] uppercase tracking-wider text-[#6B7280] hover:text-[#18181B] underline"
                        >
                          Use automatic
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setForm(f => ({ ...f, colourHex: '#C8A24B' }))}
                        className="text-[10px] uppercase tracking-wider text-[#996515] hover:text-[#18181B] underline"
                      >
                        Choose the exact shade
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 text-[10px] text-[#6B7280]">
                    {form.colourHex
                      ? 'This exact shade is shown on the website.'
                      : 'Automatic: the website guesses the shade from the name.'}
                  </p>
                </div>

                <div>
                  <label className="text-[#996515] block mb-1">COLOUR GROUP</label>
                  <input
                    type="text"
                    list="colour-groups"
                    value={form.colourGroup ?? ''}
                    onChange={e => setForm(f => ({ ...f, colourGroup: e.target.value }))}
                    placeholder="Pick from the list, e.g. butterfly stud"
                    className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                  />
                  <p className="mt-1.5 text-[10px] text-[#6B7280]">
                    Links this piece to the same design in other colours. Pick an existing group from the list
                    (it shows the colours already in it). Made for you when you add colours in the Colours box.
                  </p>
                  <datalist id="colour-groups">
                    {colourGroups.map(([g, names]) => (
                      <option key={g} value={g}>{names.slice(0, 4).join(', ')}{names.length > 4 ? '…' : ''}</option>
                    ))}
                  </datalist>
                  {form.colourGroup && colourNames.some(c => c.toLowerCase() === form.colourGroup!.trim().toLowerCase()) && (
                    <p className="mt-1 text-[10px] text-red-700">
                      "{form.colourGroup}" is a colour, not a design. This would join every piece in that colour together.
                    </p>
                  )}
                  {form.colourGroup && !colourGroups.some(([g]) => g === form.colourGroup!.trim()) && (
                    <p className="mt-1 text-[10px] text-amber-700">New group: no other piece is in it yet. Check the spelling.</p>
                  )}
                </div>
              </div>
              )}

              {/* Measurements */}
              <div>
                <label className="text-[#996515] block mb-1">DIMENSIONS (OPTIONAL)</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(['length', 'height', 'width'] as const).map(key => (
                    <div key={key}>
                      <span className="block mb-1 text-[10px] uppercase tracking-wider text-[#6B7280]">{key}</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={form.specifications?.dimensions?.[key] ?? ''}
                        onChange={e => setDimension({ [key]: e.target.value })}
                        placeholder="e.g. 2.5"
                        className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                      />
                    </div>
                  ))}
                  <div>
                    <span className="block mb-1 text-[10px] uppercase tracking-wider text-[#6B7280]">Unit</span>
                    <select
                      value={form.specifications?.dimensions?.unit ?? 'cm'}
                      onChange={e => setDimension({ unit: e.target.value as 'cm' | 'mm' | 'in' })}
                      className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs text-[#18181B]"
                    >
                      <option value="cm">cm</option>
                      <option value="mm">mm</option>
                      <option value="in">inch</option>
                    </select>
                  </div>
                </div>
                <p className="mt-1.5 text-[10px] text-[#6B7280]">
                  Shown under Specifications on the product page. Fill in only the ones that apply; leave all
                  blank for a piece with no measurements.
                </p>
              </div>

              <div className="border border-[#EAE5D9] rounded-xs">
                <button
                  type="button"
                  onClick={() => setSeoOpen(o => !o)}
                  className="w-full flex items-center justify-between p-3 text-[#996515] hover:text-[#B8860B]"
                >
                  <span className="flex items-center gap-2 uppercase tracking-wider">
                    <Globe className="w-4 h-4" />
                    Google listing (SEO)
                    <span className="normal-case tracking-normal text-[10px] text-[#6B7280]">automatic, change only if you want</span>
                  </span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${seoOpen ? 'rotate-180' : ''}`} />
                </button>

                {seoOpen && (
                  <div className="p-4 pt-1 space-y-4 border-t border-[#EAE5D9]">
                    {/* Google preview */}
                    <div className="p-3 bg-[#F5F2EB] border border-[#EAE5D9] rounded-xs space-y-0.5">
                      <span className="text-[10px] text-[#6B7280] uppercase tracking-wider block mb-1.5">Google preview</span>
                      <p className="text-[#1A73E8] text-sm leading-snug line-clamp-1">
                        {form.seoTitle || (form.name ? `${form.name} | AL-KAIFF` : 'Product Name | AL-KAIFF')}
                      </p>
                      <p className="text-emerald-700 text-[10px]">alkaif.in › products › {form.slug || form.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'your-product'}</p>
                      <p className="text-[#6B7280] text-[11px] leading-snug line-clamp-2">
                        {form.seoDescription || form.description || 'Add a meta description to control how this product appears in Google search results.'}
                      </p>
                    </div>

                    <div>
                      <label className="text-[#996515] block mb-1">SEO TITLE</label>
                      <input
                        type="text"
                        value={form.seoTitle ?? ''}
                        onChange={e => setForm({ ...form, seoTitle: e.target.value })}
                        placeholder={form.name ? `${form.name} | AL-KAIFF` : 'e.g. Royal Diamond Necklace | AL-KAIFF'}
                        className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                      />
                      <CharBar count={(form.seoTitle ?? '').length} limit={60} />
                    </div>

                    <div>
                      <label className="text-[#996515] block mb-1">SEO DESCRIPTION</label>
                      <textarea
                        rows={3}
                        value={form.seoDescription ?? ''}
                        onChange={e => setForm({ ...form, seoDescription: e.target.value })}
                        placeholder="A compelling 1–2 sentence summary shown in Google search results..."
                        className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                      />
                      <CharBar count={(form.seoDescription ?? '').length} limit={160} />
                    </div>

                    <div>
                      <label className="text-[#996515] block mb-1">SEO KEYWORDS</label>
                      <input
                        type="text"
                        value={form.seoKeywords ?? ''}
                        onChange={e => setForm({ ...form, seoKeywords: e.target.value })}
                        placeholder="gold necklace, diamond jewellery, luxury jaipur (comma separated)"
                        className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[#996515] block mb-1">WEB ADDRESS</label>
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] text-[#6B7280] shrink-0">alkaif.in/products/</span>
                        <input
                          type="text"
                          value={form.slug ?? ''}
                          onChange={e => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') })}
                          placeholder={editing ? '' : 'made from the name if left empty'}
                          className="w-full bg-[#FBF9F5] border border-[#EAE5D9] p-2.5 rounded-xs focus:border-[#B8860B] focus:outline-none"
                        />
                      </div>
                      <p className="text-[10px] text-[#6B7280] mt-1">
                        Changing it keeps the old address working: it sends visitors and Google to the new one.
                      </p>
                    </div>
                  </div>
                )}
              </div>

                                </div>
                )}
              </div>

              <div className="flex gap-6 text-[#996515]">
                {([
                  ['inStock', 'In Stock'],
                  ['featured', 'Featured'],
                  ['isNewArrival', 'New Arrival'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox" checked={!!form[key]}
                      onChange={e => setForm({ ...form, [key]: e.target.checked })}
                      className="accent-[#B8860B]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <button
                type="submit"
                disabled={isUploading || isSaving}
                className="w-full py-3 bg-[#B8860B] text-black font-semibold uppercase tracking-widest rounded-xs hover:bg-[#D19A1C] disabled:opacity-60"
              >
                {isSaving
                  ? 'SAVING…'
                  : colourRows.length > 0
                    ? editing
                      ? `Save and add ${colourRows.length} colour${colourRows.length === 1 ? '' : 's'}`
                      : `Create ${colourRows.length} colour product${colourRows.length === 1 ? '' : 's'}`
                    : 'Save Product'}
              </button>
            </form>
          </div>
        </div>
      )}
      {importOpen && (
        <React.Suspense fallback={null}>
          <ImportProducts
            onClose={() => setImportOpen(false)}
            onImported={() => { setImportOpen(false); refresh(); }}
          />
        </React.Suspense>
      )}
    </div>
  );
};
