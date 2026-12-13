import React, { useEffect, useRef, useState } from 'react';
import { X, Download, Upload, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import writeXlsxFile from 'write-excel-file/browser';
import { readSheet } from 'read-excel-file/browser';
import { apiJson } from '../api';

/**
 * The columns of the import sheet, in order. `key` is what the API reads;
 * `title` is the header written in the template (either is accepted back).
 */
const COLUMNS: { key: string; title: string; required?: boolean; help: string; example: string }[] = [
  { key: 'sku', title: 'SKU', required: true, help: 'Your own product code. Must be new: a SKU already in the shop is refused.', example: 'MS-GOLD-101' },
  { key: 'name', title: 'Name', required: true, help: 'The product name customers see.', example: 'Gold Plated Bead Mangalsutra' },
  { key: 'category', title: 'Category', required: true, help: 'One category (see the Help sheet for the list), e.g. Mangalsutra, Earrings.', example: 'Mangalsutra' },
  { key: 'collections', title: 'Collections', help: 'Any number, separated by commas (see the Help sheet). Leave empty for none.', example: 'Mangalsutra, Combo Offers' },
  { key: 'price_inr', title: 'Price (INR)', required: true, help: 'Selling price, GST included. Numbers only.', example: '499' },
  { key: 'mrp_inr', title: 'MRP (INR)', help: 'Struck-through price. Must be higher than the price, or empty.', example: '899' },
  { key: 'stock_quantity', title: 'Stock', help: 'How many are on the shelf. Empty = not counted.', example: '12' },
  { key: 'low_stock_threshold', title: 'Low stock alert at', help: 'Warn when stock falls to this. Default 3.', example: '3' },
  { key: 'subtitle', title: 'Subtitle', help: 'A short line under the name.', example: 'Stainless steel, anti-tarnish' },
  { key: 'description', title: 'Description', help: 'The full description on the product page. Good for Google: 2–4 sentences.', example: '' },
  { key: 'material', title: 'Material', help: 'e.g. Brass, Stainless steel, Alloy.', example: 'Stainless steel' },
  { key: 'colour_name', title: 'Colour', help: 'Colour name, when the design comes in more than one.', example: 'Gold' },
  { key: 'colour_hex', title: 'Colour hex', help: 'Exact swatch colour, like #C9A227. Optional.', example: '' },
  { key: 'sizes', title: 'Sizes', help: 'Separated by commas, e.g. 2.4, 2.6, 2.8. Optional.', example: '' },
  { key: 'net_quantity', title: 'Net quantity', help: 'What is in the box, e.g. 1 pair, 1 N.', example: '1 N' },
  { key: 'featured', title: 'Featured', help: 'Yes to show among featured pieces.', example: 'No' },
  { key: 'new_arrival', title: 'New arrival', help: 'Yes to mark as new.', example: 'Yes' },
  { key: 'seo_title', title: 'SEO title', help: 'The title in Google. About 50–60 characters. Empty = the name.', example: 'Gold Plated Bead Mangalsutra | AL-KAIF' },
  { key: 'seo_description', title: 'SEO description', help: 'The line under the title in Google. About 150–160 characters.', example: '' },
  { key: 'seo_keywords', title: 'SEO keywords', help: 'Separated by commas.', example: 'mangalsutra, gold mangalsutra' },
  { key: 'slug', title: 'Web address', help: 'alkaif.in/products/<this>. Empty = made from the name.', example: '' },
  { key: 'image_url', title: 'Photo URL', help: 'Optional. Without a photo the piece is saved but hidden from the website until you add one.', example: '' },
  { key: 'gallery_urls', title: 'More photo URLs', help: 'Optional, separated by commas.', example: '' },
];

type Problem = { row: number; sku: string; problems: string[] };
type Result = { rows: number; ready: number; withoutPhoto: number; problems: Problem[]; created: number; dryRun: boolean; error?: string };

const headerKey = (title: unknown) => {
  const t = String(title ?? '').trim().toLowerCase();
  const found = COLUMNS.find(c => c.key === t || c.title.toLowerCase() === t);
  return found?.key ?? null;
};

export const ImportProducts: React.FC<{ onClose: () => void; onImported: () => void }> = ({ onClose, onImported }) => {
  const [lists, setLists] = useState<{ categories: string[]; collections: string[] }>({ categories: [], collections: [] });
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState<'check' | 'save' | 'template' | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([
      apiJson<any[]>('/api/categories').catch(() => []),
      apiJson<any[]>('/api/admin/collections').catch(() => []),
    ]).then(([tree, cols]) => {
      const categories: string[] = [];
      for (const top of tree) {
        if ((top.children ?? []).length === 0) categories.push(top.name);
        for (const sub of top.children ?? []) categories.push(sub.name);
      }
      setLists({ categories, collections: cols.map(c => c.name) });
    });
  }, []);

  const downloadTemplate = async () => {
    setBusy('template');
    try {
      const header = COLUMNS.map(c => ({ value: c.title + (c.required ? ' *' : ''), fontWeight: 'bold' as const }));
      const width = COLUMNS.map(c => ({ width: Math.max(14, c.title.length + 4) }));
      const help: any[][] = [
        [{ value: 'Column', fontWeight: 'bold' }, { value: 'Required', fontWeight: 'bold' }, { value: 'What to put', fontWeight: 'bold' }],
        ...COLUMNS.map(c => [{ value: c.title }, { value: c.required ? 'Yes' : '' }, { value: c.help }]),
        [],
        [{ value: 'Categories you can use', fontWeight: 'bold' }],
        ...lists.categories.map(n => [{ value: n }]),
        [],
        [{ value: 'Collections you can use', fontWeight: 'bold' }],
        ...lists.collections.map(n => [{ value: n }]),
      ];
      await writeXlsxFile(
        [
          { sheet: 'Products', data: [header], columns: width },
          {
            sheet: 'Example',
            data: [header, COLUMNS.map(c => ({ value: c.example }))],
            columns: width,
          },
          { sheet: 'Help', data: help, columns: [{ width: 22 }, { width: 10 }, { width: 90 }] },
        ] as any
      ).toFile('al-kaif-product-import-template.xlsx');
    } catch (err: any) {
      toast.error(err?.message || 'Could not make the template');
    } finally {
      setBusy(null);
    }
  };

  const send = async (dryRun: boolean, data = rows) => {
    setBusy(dryRun ? 'check' : 'save');
    try {
      const res = await apiJson<Result>('/api/admin/products/import', {
        method: 'POST',
        body: JSON.stringify({ rows: data, dryRun }),
      });
      setResult(res);
      if (!dryRun && res.created > 0) {
        toast.success(`${res.created} products imported`);
        onImported();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Import failed');
    } finally {
      setBusy(null);
    }
  };

  const readFile = async (file: File) => {
    setFileName(file.name);
    setResult(null);
    try {
      // Always the first sheet, "Products" in the template.
      const sheet = await readSheet(file, 1);
      const [head, ...body] = sheet;
      const keys = (head ?? []).map(headerKey);
      if (!keys.includes('sku') || !keys.includes('name')) {
        toast.error('This sheet has no SKU and Name columns. Start from the template.');
        setRows([]);
        return;
      }
      const parsed = body
        .map(cells => {
          const row: Record<string, unknown> = {};
          keys.forEach((key, i) => {
            if (key && cells[i] !== null && cells[i] !== undefined) row[key] = cells[i] instanceof Date ? (cells[i] as Date).toISOString() : cells[i];
          });
          return row;
        })
        .filter(row => Object.values(row).some(v => String(v ?? '').trim() !== ''));
      setRows(parsed);
      if (parsed.length === 0) toast.error('The sheet has no product rows');
      else send(true, parsed);
    } catch (err: any) {
      toast.error(err?.message || 'Could not read that file. Save it as .xlsx and try again.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-3xl rounded-xs border border-[#EAE5D9] shadow-xl mt-10">
        <div className="flex items-center justify-between p-5 border-b border-[#EAE5D9]">
          <h2 className="font-serif text-xl text-gold-gradient uppercase">Import products from Excel</h2>
          <button onClick={onClose} aria-label="Close" className="text-[#6B7280] hover:text-[#18181B]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs">
          <ol className="list-decimal pl-5 space-y-1 text-[#4B5563]">
            <li>Download the template. Fill the <b>Products</b> sheet; the <b>Example</b> and <b>Help</b> sheets show what goes where.</li>
            <li>Upload it here. Every row is checked first, and any problem is shown with its row number. Nothing is saved until all rows are right.</li>
            <li>Photos come afterwards: a piece without one is saved but hidden from the website until you add a photo.</li>
          </ol>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={downloadTemplate}
              disabled={busy !== null}
              className="px-4 py-2.5 border border-[#B8860B] text-[#996515] font-semibold uppercase tracking-wider rounded-xs hover:bg-[#FBF5E6] flex items-center gap-2 disabled:opacity-50"
            >
              {busy === 'template' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Download template
            </button>
            <button
              onClick={() => input.current?.click()}
              disabled={busy !== null}
              className="px-4 py-2.5 bg-[#B8860B] text-black font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] flex items-center gap-2 disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              Upload filled sheet
            </button>
            <input
              ref={input}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) readFile(file);
                e.target.value = '';
              }}
            />
          </div>

          {fileName && (
            <p className="text-[#6B7280]">
              {fileName} — {rows.length} product row{rows.length === 1 ? '' : 's'}
              {busy === 'check' && <Loader2 className="inline w-3.5 h-3.5 ml-2 animate-spin" />}
            </p>
          )}

          {result && result.problems.length > 0 && (
            <div className="border border-red-500/30 bg-red-50 rounded-xs">
              <p className="p-3 font-semibold text-red-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                {result.problems.length} row{result.problems.length === 1 ? ' has' : 's have'} problems. Fix them in the sheet and upload it again.
              </p>
              <div className="max-h-72 overflow-y-auto divide-y divide-red-500/20">
                {result.problems.map(p => (
                  <div key={p.row} className="px-3 py-2 flex gap-3">
                    <span className="shrink-0 w-16 font-semibold text-red-900">Row {p.row}</span>
                    <span className="shrink-0 w-28 text-red-900 truncate">{p.sku || '—'}</span>
                    <span className="text-red-800">{p.problems.join(' · ')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result?.error && <p className="text-red-700">{result.error}</p>}

          {result && result.problems.length === 0 && result.dryRun && result.ready > 0 && (
            <div className="border border-emerald-500/30 bg-emerald-50 rounded-xs p-3 flex flex-wrap items-center justify-between gap-3">
              <span className="text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                All {result.ready} rows are right.
                {result.withoutPhoto > 0 && ` ${result.withoutPhoto} have no photo and will stay hidden until you add one.`}
              </span>
              <button
                onClick={() => send(false)}
                disabled={busy !== null}
                className="px-4 py-2 bg-[#B8860B] text-black font-semibold uppercase tracking-wider rounded-xs hover:bg-[#D19A1C] flex items-center gap-2 disabled:opacity-50"
              >
                {busy === 'save' && <Loader2 className="w-4 h-4 animate-spin" />}
                Import {result.ready} products
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
