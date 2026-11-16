import React, { useState } from 'react';
import { Loader2, Plus, X, ImagePlus } from 'lucide-react';
import { Product } from '../types';

/** One colour the shop is adding in this form, before it is saved. */
export interface ColourRow {
  key: string;
  name: string;
  /** "#RRGGBB", or empty to let the website work the shade out from the name. */
  hex: string;
  /** The first is the main photograph. */
  images: string[];
  stock: string;
  /** Empty means "same as the design". */
  price: string;
  mrp: string;
  uploading?: boolean;
}

/** Common colours, so a colour is one tap rather than something typed and spelled right. */
const PALETTE: { name: string; hex: string }[] = [
  { name: 'Gold', hex: '#C8A24B' },
  { name: 'Silver', hex: '#C7CBD1' },
  { name: 'Rose Gold', hex: '#D99A8A' },
  { name: 'Black', hex: '#1E1E1E' },
  { name: 'White', hex: '#F7F5F0' },
  { name: 'Red', hex: '#B3261E' },
  { name: 'Maroon', hex: '#6E1B23' },
  { name: 'Pink', hex: '#F06292' },
  { name: 'Peach', hex: '#F4B89E' },
  { name: 'Orange', hex: '#E07B2A' },
  { name: 'Yellow', hex: '#E3BE3F' },
  { name: 'Green', hex: '#2FA05B' },
  { name: 'Mint', hex: '#9ADCB9' },
  { name: 'Blue', hex: '#3A6FB0' },
  { name: 'Navy', hex: '#20365B' },
  { name: 'Purple', hex: '#7B4EA3' },
  { name: 'Lavender', hex: '#B9A3DD' },
];

const NEUTRAL = '#B9B2A4';
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/**
 * The colours of a design, in one place.
 *
 * Tap the colours it comes in, add each one's photographs and stock, and one
 * Save makes a product for every colour and links them together. Colours that
 * already exist are listed above, so the whole design can be seen at a glance.
 */
export const ColourEditor: React.FC<{
  rows: ColourRow[];
  setRows: React.Dispatch<React.SetStateAction<ColourRow[]>>;
  /** Colours that already exist for this design (the piece being edited included). */
  existing: Product[];
  /** The piece being edited, if any; null while adding a new design. */
  editingId: string | null;
  /** The colour this piece itself already has, so it is not offered again. */
  ownColour: string;
  basePrice: number | undefined;
  baseMrp: number | null | undefined;
  uploadImage: (file: File) => Promise<string | null>;
  onJump: (p: Product) => void;
  onUnlink: (p: Product) => void;
}> = ({ rows, setRows, existing, editingId, ownColour, basePrice, baseMrp, uploadImage, onJump, onUnlink }) => {
  const [otherName, setOtherName] = useState('');
  const [otherHex, setOtherHex] = useState('');

  const taken = new Set(
    [ownColour, ...existing.map(x => x.colourName ?? ''), ...rows.map(r => r.name)]
      .map(n => n.trim().toLowerCase())
      .filter(Boolean)
  );

  const add = (name: string, hex: string) => {
    const clean = name.trim();
    if (!clean || taken.has(clean.toLowerCase())) return;
    setRows(prev => [...prev, { key: `${Date.now()}-${Math.random()}`, name: clean, hex, images: [], stock: '', price: '', mrp: '' }]);
  };

  const patch = (key: string, change: Partial<ColourRow>) =>
    setRows(prev => prev.map(r => (r.key === key ? { ...r, ...change } : r)));

  const removeRow = (row: ColourRow) => {
    if (row.images.length > 0 && !window.confirm(`Remove ${row.name} and its ${row.images.length} photo${row.images.length === 1 ? '' : 's'}?`)) return;
    setRows(prev => prev.filter(r => r.key !== row.key));
  };

  const addPhotos = async (key: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    patch(key, { uploading: true });
    const urls: string[] = [];
    for (const file of Array.from(files)) {
      const url = await uploadImage(file);
      if (url) urls.push(url);
    }
    setRows(prev => prev.map(r => (r.key === key ? { ...r, images: [...r.images, ...urls], uploading: false } : r)));
  };

  const field = 'w-full bg-white border border-[#EAE5D9] p-2 rounded-xs text-xs focus:border-[#B8860B] focus:outline-none';
  const caption = 'block mb-1 text-[10px] uppercase tracking-wider text-[#6B7280]';

  return (
    <div className="border border-[#EAE5D9] rounded-xs p-4 bg-[#FBF9F5] space-y-4">
      <p className="text-[#996515]">COLOURS</p>

      {/* the colours that already exist */}
      {existing.length > 1 && (
        <ul className="divide-y divide-[#EAE5D9] border border-[#EAE5D9] rounded-xs bg-white">
          {existing.map(x => (
            <li key={x.id} className="flex items-center gap-3 p-2.5">
              <img src={x.image} alt="" loading="lazy" className="w-10 h-10 object-cover rounded-xs border border-[#EAE5D9] shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block truncate">
                  <span
                    className="inline-block w-3 h-3 mr-1.5 align-middle rounded-full border border-[#EAE5D9]"
                    style={{ background: x.colourHex || NEUTRAL }}
                  />
                  {x.colourName || '(no colour name)'}
                  <span className="text-[#6B7280]"> · {inr(x.priceINR)}</span>
                  {!x.inStock || x.stockQuantity === 0 ? <span className="text-red-700"> · sold out</span> : null}
                </span>
                <span className="block truncate text-[10px] text-[#6B7280]">{x.name}</span>
              </span>
              {x.id === editingId ? (
                <span className="text-[10px] uppercase tracking-wider text-[#996515]">This one</span>
              ) : (
                <button type="button" onClick={() => onJump(x)} className="text-[10px] uppercase tracking-wider text-[#996515] hover:text-[#18181B] underline">
                  Edit
                </button>
              )}
              <button type="button" onClick={() => onUnlink(x)} title="Take this piece out of the group" className="text-[10px] uppercase tracking-wider text-red-700 hover:text-red-900 underline">
                Unlink
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* tap the colours it comes in */}
      <div>
        <span className={caption}>
          {editingId ? 'Add more colours — tap to choose' : 'Which colours does this design come in? Tap to choose'}
        </span>
        <div className="flex flex-wrap gap-2">
          {PALETTE.map(c => {
            const isTaken = taken.has(c.name.toLowerCase());
            const chosen = rows.some(r => r.name.toLowerCase() === c.name.toLowerCase());
            return (
              <button
                key={c.name}
                type="button"
                disabled={isTaken && !chosen}
                onClick={() => {
                  if (chosen) {
                    const row = rows.find(r => r.name.toLowerCase() === c.name.toLowerCase());
                    if (row) removeRow(row);
                  } else {
                    add(c.name, c.hex);
                  }
                }}
                className={`inline-flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full border text-xs transition ${
                  chosen
                    ? 'border-[#B8860B] bg-[#B8860B]/15 text-[#996515] font-semibold'
                    : 'border-[#EAE5D9] bg-white text-[#18181B] hover:border-[#B8860B]/60 disabled:opacity-40 disabled:hover:border-[#EAE5D9]'
                }`}
                title={isTaken && !chosen ? 'Already one of this design\'s colours' : undefined}
              >
                <span className="w-5 h-5 rounded-full border border-black/15" style={{ background: c.hex }} />
                {c.name}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={otherName}
            onChange={e => setOtherName(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add(otherName, otherHex);
                setOtherName('');
                setOtherHex('');
              }
            }}
            placeholder="A colour not above, e.g. Champagne"
            className={`${field} max-w-xs`}
          />
          <input
            type="color"
            value={otherHex || '#C8A24B'}
            onChange={e => setOtherHex(e.target.value.toUpperCase())}
            title="The shade shown on the website (optional)"
            className="h-9 w-12 p-0 border border-[#EAE5D9] rounded-xs bg-transparent cursor-pointer"
          />
          <button
            type="button"
            onClick={() => { add(otherName, otherHex); setOtherName(''); setOtherHex(''); }}
            className="inline-flex items-center gap-1 px-3 py-2 border border-[#B8860B]/60 text-[#996515] hover:border-[#B8860B] rounded-xs uppercase tracking-wider text-[10px]"
          >
            <Plus className="w-3 h-3" /> Add colour
          </button>
        </div>
      </div>

      {/* one card per colour being added */}
      {rows.length > 0 && (
        <div className="space-y-3">
          {rows.map(row => (
            <div key={row.key} className="bg-white border border-[#EAE5D9] rounded-xs p-3 space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full border border-black/15 shrink-0" style={{ background: row.hex || NEUTRAL }} />
                <input
                  type="text"
                  value={row.name}
                  onChange={e => patch(row.key, { name: e.target.value })}
                  className={`${field} font-semibold max-w-[14rem]`}
                  aria-label="Colour name"
                />
                <span className="flex-1" />
                <button type="button" onClick={() => removeRow(row)} className="text-[#6B7280] hover:text-red-700" aria-label={`Remove ${row.name}`}>
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <span className={caption}>Photos of this colour (the first is the main one) *</span>
                <div className="flex flex-wrap items-center gap-2">
                  {row.images.map((url, i) => (
                    <div key={url + i} className="relative">
                      <button
                        type="button"
                        title={i === 0 ? 'Main photo' : 'Make this the main photo'}
                        onClick={() => i !== 0 && patch(row.key, { images: [url, ...row.images.filter((_, j) => j !== i)] })}
                        className={`block rounded-xs overflow-hidden border ${i === 0 ? 'border-[#B8860B]' : 'border-[#EAE5D9]'}`}
                      >
                        <img src={url} alt="" className="w-16 h-16 object-cover" />
                        {i === 0 && <span className="absolute left-0 bottom-0 right-0 bg-[#B8860B] text-black text-[9px] text-center uppercase">Main</span>}
                      </button>
                      <button
                        type="button"
                        aria-label="Remove photo"
                        onClick={() => patch(row.key, { images: row.images.filter((_, j) => j !== i) })}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-600 text-white grid place-items-center"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                  <label className="w-16 h-16 border border-dashed border-[#B8860B]/60 rounded-xs grid place-items-center cursor-pointer text-[#996515] hover:bg-[#B8860B]/10">
                    {row.uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-5 h-5" />}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={e => { addPhotos(row.key, e.target.files); e.target.value = ''; }}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 max-w-md">
                <div>
                  <span className={caption}>Stock</span>
                  <input type="number" min={0} value={row.stock} placeholder="not counted"
                    onChange={e => patch(row.key, { stock: e.target.value })} className={field} />
                </div>
                <div>
                  <span className={caption}>Price</span>
                  <input type="number" min={1} value={row.price} placeholder={basePrice ? String(basePrice) : 'same'}
                    onChange={e => patch(row.key, { price: e.target.value })} className={field} />
                </div>
                <div>
                  <span className={caption}>MRP</span>
                  <input type="number" min={1} value={row.mrp} placeholder={baseMrp ? String(baseMrp) : 'none'}
                    onChange={e => patch(row.key, { mrp: e.target.value })} className={field} />
                </div>
              </div>
              <p className="text-[10px] text-[#6B7280]">Leave Price and MRP empty to use the design's. Stock empty means not counted.</p>
            </div>
          ))}
        </div>
      )}

      <p className="text-[10px] text-[#6B7280]">
        {editingId
          ? 'The colours you choose are created when you press Save. They copy this piece\'s description, sizes and measurements.'
          : 'Each colour becomes its own product, named after the design, and they are linked automatically. Leave this empty for a piece with only one colour.'}
      </p>
    </div>
  );
};
