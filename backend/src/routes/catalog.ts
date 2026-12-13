import { Hono } from 'hono';
import { getDb, rowToProduct, productToRow, rowToCategory, buildCategoryTree, cleanSlug } from '../lib/db';
import { requireAdmin } from '../lib/auth';
import { getPriceTierSettings, priceTierOf, TIER_IDS } from '../lib/settings';
import { CartError } from '../lib/http';
import type { AppEnv } from '../lib/http';
import { fetchAll } from '../lib/fetch-all';
import { readCatalogue, storeCatalogue } from '../lib/catalogue-cache';
import { catalogueRows, catalogueSnapshot, isVisible } from '../lib/catalogue-snapshot';
import { assertSkuFree, setProductCollections, uniqueSlug } from '../lib/product-admin';

/**
 * The columns a product card, the bag and the checkout need. ?view=card leaves
 * out the long text (description, story, SEO) and the gallery, which only the
 * product page uses — most of the weight of the full answer.
 */
const CARD_COLUMNS = [
  'id', 'name', 'subtitle', 'category', 'subcategory', 'price_inr', 'mrp_inr', 'price_usd',
  'image', 'featured', 'is_new_arrival', 'in_stock', 'stock_quantity', 'low_stock_threshold',
  'net_quantity', 'sku', 'sizes', 'colour_name', 'colour_group', 'colour_hex', 'created_at',
  'archived',
];

/** A database row cut down to what a card shows: the long text and gallery left out. */
function cardRow(row: any): any {
  const out: any = {};
  for (const column of CARD_COLUMNS) out[column] = row[column];
  const material = row.specifications?.material;
  out.specifications = material ? { material } : {};
  return out;
}

/**
 * Pasted into a filter, a comma or a bracket in a search term could rewrite
 * the filter around it. Only the characters a client could reasonably be
 * searching for survive.
 */
const safeSearch = (search: string) =>
  String(search).replace(/[^\p{L}\p{N} .&-]/gu, ' ').trim().slice(0, 80);

const app = new Hono<AppEnv>();

// ---------------------------------------------------------------- products

app.get('/api/products', async c => {
  const { category, subcategory, search, featured, newArrival, archived, tier, view, collection } = c.req.query();
  const card = view === 'card';

  // The archive is the panel's business: read straight from the database, never cached.
  if (archived === 'true') {
    const db = getDb(c.env);
    const rows = await fetchAll<any>((from, to) => {
      let query = db
        .from('products')
        .select('*')
        .eq('archived', true)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true });
      if (category && category !== 'all') query = query.eq('category', category);
      if (subcategory) query = query.eq('subcategory', subcategory);
      return query.range(from, to);
    });
    const tiers = await getPriceTierSettings(c.env);
    const products = rows.map(row => {
      const product = rowToProduct(card ? cardRow(row) : row);
      return { ...product, priceTier: priceTierOf(product.priceINR, tiers) };
    });
    return c.json(products, 200, { 'Cache-Control': 'no-store' });
  }

  const headers = { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' };
  const cacheKey = new URL(c.req.url).search;
  const cached = readCatalogue(cacheKey);
  if (cached) return c.body(cached, 200, { ...headers, 'Content-Type': 'application/json', 'X-Catalogue-Cache': 'HIT' });

  // Cut from the saved catalogue (see lib/catalogue-snapshot), not read from
  // Supabase each time.
  const defer = (p: Promise<unknown>) => {
    try {
      c.executionCtx.waitUntil(p);
    } catch {
      // No execution context (tests): let it run on its own.
    }
  };
  const snapshot = await catalogueSnapshot(c.env, defer);
  // A piece with no photo yet (an Excel import waiting for one) is not shown.
  let rows = snapshot.rows.filter(isVisible);
  if (collection) {
    // In the order the shop arranged the collection.
    const wanted = snapshot.collections.find(k => k.id === collection && k.active);
    const byId = new Map(rows.map(r => [r.id, r]));
    rows = (wanted?.productIds ?? []).map(id => byId.get(id)).filter(Boolean);
  }
  if (category && category !== 'all') rows = rows.filter(r => r.category === category);
  if (subcategory) rows = rows.filter(r => r.subcategory === subcategory);
  if (featured === 'true') rows = rows.filter(r => r.featured === true);
  if (newArrival === 'true') rows = rows.filter(r => r.is_new_arrival === true);
  if (search) {
    const term = safeSearch(search).toLowerCase();
    if (term) {
      rows = rows.filter(r =>
        [r.name, r.description, r.subtitle].some(v => typeof v === 'string' && v.toLowerCase().includes(term))
      );
    }
  }

  // The band is worked out from the price every time it is asked for, so a
  // piece cannot be sitting in Premium with a Classic price beside it.
  const tiers = await getPriceTierSettings(c.env);
  let products = rows.map(row => {
    const product = rowToProduct(card ? cardRow(row) : row);
    return { ...product, priceTier: priceTierOf(product.priceINR, tiers) };
  });

  if (tier) {
    const wanted = String(tier).toLowerCase();
    products = products.filter(p => TIER_IDS[p.priceTier] === wanted);
  }

  const body = JSON.stringify(products);
  storeCatalogue(cacheKey, body);
  return c.body(body, 200, { ...headers, 'Content-Type': 'application/json' });
});

app.get('/api/products/:id', async c => {
  // From the saved catalogue too: it holds every piece that is not archived,
  // and an archived piece stays gone even for someone holding an old link.
  const rows = await catalogueRows(c.env, p => {
    try {
      c.executionCtx.waitUntil(p);
    } catch {
      // No execution context (tests).
    }
  });
  const data = rows.find(r => r.id === c.req.param('id'));
  if (!data || !isVisible(data)) return c.json({ error: 'Product not found' }, 404);
  return c.json(rowToProduct(data));
});

/**
 * A piece by its web address. An address it used to have answers with the one
 * it has now, so the website can send a permanent (301) redirect.
 */
app.get('/api/products/by-slug/:slug', async c => {
  const slug = cleanSlug(c.req.param('slug'));
  const rows = await catalogueRows(c.env, p => {
    try {
      c.executionCtx.waitUntil(p);
    } catch {
      // No execution context (tests).
    }
  });
  const found = rows.find(r => r.slug === slug && isVisible(r));
  if (found) return c.json({ product: rowToProduct(found) });

  const { data: moved } = await getDb(c.env)
    .from('product_slug_redirects')
    .select('product_id')
    .eq('slug', slug)
    .maybeSingle();
  const target = moved ? rows.find(r => r.id === moved.product_id && isVisible(r)) : null;
  if (target?.slug) return c.json({ redirectTo: target.slug });
  return c.json({ error: 'Product not found' }, 404);
});

/**
 * Every product the shop has that is not archived — pieces waiting for a photo
 * included — with the collections each is in. For the panel.
 */
app.get('/api/admin/products', requireAdmin, async c => {
  const snapshot = await catalogueSnapshot(c.env, p => {
    try {
      c.executionCtx.waitUntil(p);
    } catch {
      // No execution context (tests).
    }
  });
  const memberOf = new Map<string, string[]>();
  for (const k of snapshot.collections) {
    for (const id of k.productIds) memberOf.set(id, [...(memberOf.get(id) ?? []), k.id]);
  }
  const tiers = await getPriceTierSettings(c.env);
  return c.json(
    snapshot.rows.map(row => {
      const product = rowToProduct(row);
      return { ...product, priceTier: priceTierOf(product.priceINR, tiers), collectionIds: memberOf.get(row.id) ?? [] };
    }),
    200,
    { 'Cache-Control': 'no-store' }
  );
});

/**
 * Keeps the struck-through price honest.
 *
 * The database has a constraint, but a raw constraint violation reaches the
 * panel as a wall of Postgres, so the same rule is stated here in a sentence
 * the shop can act on. On an edit the selling price may not be in the patch, so
 * the stored one is fetched rather than assumed.
 */
async function assertMrpAbovePrice(
  db: ReturnType<typeof getDb>,
  row: Record<string, unknown>,
  productId?: string
): Promise<void> {
  if (row.mrp_inr === undefined || row.mrp_inr === null) return;
  const mrp = Number(row.mrp_inr);

  let price = row.price_inr === undefined ? NaN : Number(row.price_inr);
  if (Number.isNaN(price) && productId) {
    const { data } = await db
      .from('products')
      .select('price_inr')
      .eq('id', productId)
      .maybeSingle();
    price = Number(data?.price_inr ?? NaN);
  }
  if (Number.isNaN(price)) return;

  if (mrp <= price) {
    throw new CartError(
      `The MRP must be higher than the selling price. ₹${mrp} is not above ₹${price} — leave the MRP blank if this piece is not discounted.`
    );
  }
}

/**
 * Changes the selling price and MRP of many products at once.
 *
 * The panel works out the new figures; this checks every one of them again,
 * because a bulk change is the easiest way to price a whole shelf wrongly. A
 * product that fails is reported and left as it was — it does not stop the
 * rest — and the old figures come back so the change can be undone.
 */
app.post('/api/pricing/bulk', requireAdmin, async c => {
  const body = await c.req
    .json<{ changes?: { id?: unknown; priceINR?: unknown; mrpINR?: unknown }[] }>()
    .catch(() => ({} as { changes?: { id?: unknown; priceINR?: unknown; mrpINR?: unknown }[] }));
  const changes = Array.isArray(body.changes) ? body.changes : [];
  if (changes.length === 0) throw new CartError('There are no price changes to save');
  if (changes.length > 1000) throw new CartError('Change at most 1,000 products at a time');

  const clean: { id: string; price: number; mrp: number | null }[] = [];
  const seen = new Set<string>();
  for (const change of changes) {
    const id = String(change?.id ?? '');
    const price = Math.round(Number(change?.priceINR));
    const mrpRaw = change?.mrpINR;
    const mrp = mrpRaw === null || mrpRaw === undefined || mrpRaw === '' ? null : Math.round(Number(mrpRaw));

    if (!id || seen.has(id)) throw new CartError('A product appears twice, or has no id');
    if (!Number.isFinite(price) || price < 1 || price > 1_000_000) {
      throw new CartError(`${id}: the selling price must be between ₹1 and ₹10,00,000`);
    }
    if (mrp !== null && (!Number.isFinite(mrp) || mrp <= price)) {
      throw new CartError(
        `${id}: the MRP must be higher than the selling price (₹${price}) — leave it blank for no discount`
      );
    }
    seen.add(id);
    clean.push({ id, price, mrp });
  }

  const db = getDb(c.env);
  // Read in groups of 200: a single "id in (...)" with thousands of ids is
  // both past Supabase's 1,000-row answer and too long for a URL.
  const existing: any[] = [];
  const ids = clean.map(x => x.id);
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db
      .from('products')
      .select('id, price_inr, mrp_inr')
      .in('id', ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
    existing.push(...(data ?? []));
  }
  const before = new Map(existing.map((r: any) => [r.id, r]));

  const failed: { id: string; error: string }[] = [];
  const undo: { id: string; priceINR: number; mrpINR: number | null }[] = [];
  let updated = 0;

  const todo = clean.filter(x => {
    if (before.has(x.id)) return true;
    failed.push({ id: x.id, error: 'Product not found' });
    return false;
  });

  // In small groups, so a long list does not open a hundred connections at once.
  for (let i = 0; i < todo.length; i += 20) {
    await Promise.all(
      todo.slice(i, i + 20).map(async x => {
        const { error: err } = await db
          .from('products')
          .update({ price_inr: x.price, mrp_inr: x.mrp })
          .eq('id', x.id);
        if (err) {
          failed.push({ id: x.id, error: err.message });
          return;
        }
        const old: any = before.get(x.id);
        undo.push({
          id: x.id,
          priceINR: Number(old.price_inr),
          mrpINR: old.mrp_inr === null || old.mrp_inr === undefined ? null : Number(old.mrp_inr),
        });
        updated++;
      })
    );
  }

  return c.json({ updated, failed, undo });
});

app.post('/api/products', requireAdmin, async c => {
  const body = await c.req.json();
  const db = getDb(c.env);
  const row = productToRow(body);
  row.id = body.id && String(body.id).startsWith('p-') ? body.id : `p-${Date.now()}`;
  if (!row.sku) row.sku = `ALK-NEW-${Math.floor(1000 + Math.random() * 9000)}`;
  // The form no longer collects a dollar price, but the column is NOT NULL on
  // databases created before migration 003.
  if (row.price_usd === undefined) row.price_usd = 0;
  await assertMrpAbovePrice(db, row);
  await assertSkuFree(db, row.sku);
  // Its own address, from the one asked for or from its name. A copy of a
  // piece arrives with the original's address and gets a new one.
  row.slug = await uniqueSlug(db, String(body.slug || body.name || row.id));

  const { data, error } = await db.from('products').insert(row).select('*').single();
  if (error || !data) throw new Error(error?.message ?? 'Insert failed');
  await setProductCollections(db, data.id, body.collectionIds);
  return c.json({ ...rowToProduct(data), collectionIds: Array.isArray(body.collectionIds) ? body.collectionIds : [] }, 201);
});

app.put('/api/products/:id', requireAdmin, async c => {
  const body = await c.req.json();
  const db = getDb(c.env);
  const row = productToRow(body);
  delete row.id; // never change the primary key
  // Clearing the SKU field hands the code back to us, same as on create.
  if (row.sku !== undefined && !row.sku) row.sku = `ALK-NEW-${Math.floor(1000 + Math.random() * 9000)}`;
  const id = c.req.param('id')!;
  await assertMrpAbovePrice(db, row, id);
  if (row.sku !== undefined) await assertSkuFree(db, row.sku, id);

  // A changed address: the old one keeps working, as a permanent redirect.
  let oldSlug: string | null = null;
  if (row.slug !== undefined) {
    const { data: current } = await db.from('products').select('slug').eq('id', id).maybeSingle();
    if (!row.slug || row.slug === current?.slug) {
      delete row.slug;
    } else {
      const free = await uniqueSlug(db, String(row.slug), id);
      if (free !== row.slug) throw new CartError(`The address /products/${row.slug} is already used by another piece`);
      oldSlug = current?.slug ?? null;
    }
  }

  const { data, error } = await db.from('products').update(row).eq('id', id).select('*').maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Product not found' }, 404);
  if (oldSlug) {
    await db.from('product_slug_redirects').upsert({ slug: oldSlug, product_id: id });
    // An address given back to a piece is live again, not a redirect.
    await db.from('product_slug_redirects').delete().eq('slug', data.slug);
  }
  await setProductCollections(db, id, body.collectionIds);
  return c.json(rowToProduct(data));
});

/** Archive or restore. Keeps the record and its order history intact. */
app.put('/api/products/:id/archive', requireAdmin, async c => {
  const { archived } = await c.req.json<{ archived?: boolean }>();
  const isArchiving = archived !== false;
  const db = getDb(c.env);

  const { data, error } = await db
    .from('products')
    .update({ archived: isArchiving, archived_at: isArchiving ? new Date().toISOString() : null })
    .eq('id', c.req.param('id'))
    .select('*')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Product not found' }, 404);
  return c.json(rowToProduct(data));
});

app.delete('/api/products/:id', requireAdmin, async c => {
  const db = getDb(c.env);
  const { data, error } = await db.from('products').delete().eq('id', c.req.param('id')).select('id').maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Product not found' }, 404);
  return c.json({ message: 'Product deleted', id: data.id });
});

// ---------------------------------------------------------------- categories

function slugify(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

app.get('/api/categories', async c => {
  const db = getDb(c.env);
  const { data, error } = await db.from('categories').select('*');
  if (error) throw new Error(error.message);
  return c.json(buildCategoryTree(data ?? []));
});

app.post('/api/categories', requireAdmin, async c => {
  const { name, parentId } = await c.req.json();
  if (!name || !String(name).trim()) return c.json({ error: 'Category name is required' }, 400);

  const db = getDb(c.env);
  if (parentId) {
    const { data: parent } = await db.from('categories').select('id, parent_id').eq('id', parentId).maybeSingle();
    if (!parent) return c.json({ error: 'Parent category not found' }, 404);
    if (parent.parent_id) return c.json({ error: 'Only one level of sub-categories is supported' }, 400);
  }

  const id = slugify(String(name));
  if (!id) return c.json({ error: 'Category name must contain letters or numbers' }, 400);

  const { data, error } = await db
    .from('categories')
    .insert({ id, name: String(name).trim(), parent_id: parentId ?? null })
    .select('*')
    .single();
  if (error) {
    if (error.code === '23505') return c.json({ error: 'A category with this name already exists' }, 409);
    throw new Error(error.message);
  }
  return c.json(rowToCategory(data), 201);
});

app.put('/api/categories/:id', requireAdmin, async c => {
  const { name, sort, description, seoTitle, seoDescription } = await c.req.json();
  const updates: Record<string, unknown> = {};
  if (name !== undefined) updates.name = String(name).trim();
  if (sort !== undefined) updates.sort = Number(sort) || 0;
  const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max) || null;
  if (description !== undefined) updates.description = text(description, 2000);
  if (seoTitle !== undefined) updates.seo_title = text(seoTitle, 120);
  if (seoDescription !== undefined) updates.seo_description = text(seoDescription, 320);
  if (Object.keys(updates).length === 0) return c.json({ error: 'Nothing to update' }, 400);

  const db = getDb(c.env);
  const { data, error } = await db
    .from('categories')
    .update(updates)
    .eq('id', c.req.param('id'))
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Category not found' }, 404);
  return c.json(rowToCategory(data));
});

app.delete('/api/categories/:id', requireAdmin, async c => {
  const db = getDb(c.env);
  // Sub-categories are removed automatically (ON DELETE CASCADE); products keep
  // their text value and simply show under "all" until reassigned.
  const { data, error } = await db.from('categories').delete().eq('id', c.req.param('id')).select('id').maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Category not found' }, 404);
  return c.json({ message: 'Category deleted', id: data.id });
});


export default app;
