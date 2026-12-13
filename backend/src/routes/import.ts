/**
 * Products from an Excel sheet.
 *
 * The panel reads the sheet in the browser and sends its rows here twice:
 * first with dryRun, to get every problem listed row by row before anything is
 * saved, then for real. Nothing is saved while any row has a problem, and a SKU
 * already in the shop — or twice in the sheet — is always a problem.
 *
 * Photos come afterwards. A piece without one is saved but not shown on the
 * website until a photo is added.
 */
import { Hono } from 'hono';
import { cleanSlug, getDb, productToRow } from '../lib/db';
import { requireAdmin } from '../lib/auth';
import type { AppEnv } from '../lib/http';
import { CartError } from '../lib/http';
import { fetchAll } from '../lib/fetch-all';

const app = new Hono<AppEnv>();

const MAX_ROWS = 2000;

type Raw = Record<string, unknown>;

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const yes = (v: unknown) => /^(y|yes|true|1|haan|ha)$/i.test(text(v));
const list = (v: unknown) =>
  text(v)
    .split(/[,;|\n]/)
    .map(x => x.trim())
    .filter(Boolean);

export interface ImportProblem {
  row: number;
  sku: string;
  problems: string[];
}

app.post('/api/admin/products/import', requireAdmin, async c => {
  const body = await c.req.json<{ rows?: Raw[]; dryRun?: boolean }>().catch(() => ({} as any));
  const rows: Raw[] = Array.isArray(body.rows) ? body.rows : [];
  if (rows.length === 0) throw new CartError('The sheet has no product rows');
  if (rows.length > MAX_ROWS) throw new CartError(`Import at most ${MAX_ROWS} rows at a time`);
  const dryRun = body.dryRun !== false;
  const db = getDb(c.env);

  // What the shop has today, read once.
  const [categories, collections, existing] = await Promise.all([
    db.from('categories').select('id, name, parent_id'),
    db.from('collections').select('id, name'),
    fetchAll<any>((from, to) => db.from('products').select('id, sku, slug').order('id').range(from, to)),
  ]);
  if (categories.error) throw new Error(categories.error.message);
  if (collections.error) throw new Error(collections.error.message);

  const byKey = <T extends { id: string; name: string }>(items: T[]) => {
    const m = new Map<string, T>();
    for (const item of items) {
      m.set(item.id.toLowerCase(), item);
      m.set(item.name.trim().toLowerCase(), item);
      m.set(cleanSlug(item.name), item);
    }
    return m;
  };
  const categoryOf = byKey((categories.data ?? []) as any[]);
  const collectionOf = byKey((collections.data ?? []) as any[]);
  const skusInShop = new Set(existing.map(r => text(r.sku).toUpperCase()).filter(Boolean));
  const slugsTaken = new Set(existing.map(r => r.slug).filter(Boolean));
  const skusInSheet = new Map<string, number>();

  const problems: ImportProblem[] = [];
  const ready: { row: Record<string, unknown>; collectionIds: string[] }[] = [];
  const stamp = Date.now();

  rows.forEach((raw, index) => {
    const rowNumber = index + 2; // the sheet's own numbering: row 1 is the header
    const issues: string[] = [];
    const sku = text(raw.sku).toUpperCase();
    const name = text(raw.name);

    if (!sku) issues.push('SKU is missing');
    else if (sku.length > 60) issues.push('SKU is longer than 60 characters');
    else if (skusInShop.has(sku)) issues.push(`SKU ${sku} is already in the shop`);
    else if (skusInSheet.has(sku)) issues.push(`SKU ${sku} is also on row ${skusInSheet.get(sku)}`);
    if (sku) skusInSheet.set(sku, skusInSheet.get(sku) ?? rowNumber);

    if (!name) issues.push('Name is missing');
    else if (name.length > 200) issues.push('Name is longer than 200 characters');

    const category = categoryOf.get(text(raw.category).toLowerCase()) ?? categoryOf.get(cleanSlug(raw.category));
    if (!text(raw.category)) issues.push('Category is missing');
    else if (!category) issues.push(`Category "${text(raw.category)}" does not exist — add it on the Categories page first`);

    const price = Number(text(raw.price_inr).replace(/[₹,\s]/g, ''));
    if (!text(raw.price_inr)) issues.push('Price is missing');
    else if (!Number.isFinite(price) || price < 1 || price > 1_000_000) issues.push('Price must be a number between 1 and 10,00,000');

    const mrpText = text(raw.mrp_inr).replace(/[₹,\s]/g, '');
    const mrp = mrpText ? Number(mrpText) : null;
    if (mrp !== null && (!Number.isFinite(mrp) || mrp <= price)) issues.push('MRP must be higher than the price (or left empty)');

    const stockText = text(raw.stock_quantity);
    const stock = stockText === '' ? null : Number(stockText);
    if (stock !== null && (!Number.isInteger(stock) || stock < 0)) issues.push('Stock must be a whole number, 0 or more');

    const collectionIds: string[] = [];
    for (const wanted of list(raw.collections)) {
      const k = collectionOf.get(wanted.toLowerCase()) ?? collectionOf.get(cleanSlug(wanted));
      if (k) collectionIds.push(k.id);
      else issues.push(`Collection "${wanted}" does not exist — create it on the Collections page first`);
    }

    const hex = text(raw.colour_hex);
    if (hex && !/^#?[0-9a-f]{6}$/i.test(hex)) issues.push('Colour hex must look like #C9A227');

    let slug = cleanSlug(text(raw.slug) || name) || cleanSlug(sku);
    if (text(raw.slug) && slugsTaken.has(slug)) issues.push(`The address /products/${slug} is already used`);
    let n = 2;
    while (slugsTaken.has(slug)) slug = `${cleanSlug(text(raw.slug) || name) || cleanSlug(sku)}-${n++}`;

    if (issues.length > 0) {
      problems.push({ row: rowNumber, sku, problems: issues });
      return;
    }
    slugsTaken.add(slug);

    const isTop = !category!.parent_id;
    const image = text(raw.image_url);
    const material = text(raw.material);
    const row = productToRow({
      name,
      subtitle: text(raw.subtitle),
      category: (isTop ? category!.id : category!.parent_id) as any,
      subcategory: isTop ? null : category!.id,
      priceINR: price,
      mrpINR: mrp as any,
      priceUSD: 0,
      image,
      secondaryImages: list(raw.gallery_urls),
      description: text(raw.description),
      featured: yes(raw.featured),
      isNewArrival: yes(raw.new_arrival),
      inStock: stock === null ? true : stock > 0,
      stockQuantity: stock as any,
      lowStockThreshold: text(raw.low_stock_threshold) === '' ? 3 : (Number(raw.low_stock_threshold) as any),
      specifications: material ? { material } : {},
      sku,
      sizes: list(raw.sizes),
      colourName: text(raw.colour_name) || null,
      colourHex: hex ? (hex.startsWith('#') ? hex : `#${hex}`) : null,
      netQuantity: text(raw.net_quantity) || null,
      seoTitle: text(raw.seo_title) || null,
      seoDescription: text(raw.seo_description) || null,
      seoKeywords: text(raw.seo_keywords) || null,
    } as any);
    row.id = `p-${stamp}-${index}`;
    row.slug = slug;
    ready.push({ row, collectionIds });
  });

  const summary = {
    rows: rows.length,
    ready: ready.length,
    withoutPhoto: ready.filter(r => !r.row.image).length,
    problems,
  };
  if (dryRun || problems.length > 0) return c.json({ ...summary, created: 0, dryRun: true });

  // Saved in groups; the database's unique SKU rule is the final word.
  const created: string[] = [];
  for (let i = 0; i < ready.length; i += 200) {
    const chunk = ready.slice(i, i + 200);
    const { error } = await db.from('products').insert(chunk.map(r => r.row));
    if (error) {
      const message =
        error.code === '23505'
          ? 'A SKU or address in this group was taken while importing. Nothing in this group was saved.'
          : error.message;
      return c.json(
        { ...summary, created: created.length, dryRun: false, error: `Rows ${i + 2}–${i + chunk.length + 1}: ${message}` },
        created.length > 0 ? 207 : 400
      );
    }
    created.push(...chunk.map(r => String(r.row.id)));
    const links = chunk.flatMap(r =>
      r.collectionIds.map(collection_id => ({ collection_id, product_id: r.row.id, position: 1_000_000 }))
    );
    if (links.length > 0) {
      const { error: linkErr } = await db.from('collection_products').insert(links);
      if (linkErr) console.error('import: collections not linked', linkErr.message);
    }
  }
  return c.json({ ...summary, created: created.length, dryRun: false }, 201);
});

export default app;
