/**
 * Collections: where a piece is shown (Bridal, Kundan, Festive Offer...).
 *
 * A category says what a piece is — one each. A collection is a shelf it is put
 * on, and a piece can sit on any number of them while staying one product with
 * one stock count. The public reads come from the saved catalogue
 * (lib/catalogue-snapshot), not from Supabase.
 */
import { Hono } from 'hono';
import { cleanSlug, getDb, rowToProduct } from '../lib/db';
import { requireAdmin } from '../lib/auth';
import type { AppEnv } from '../lib/http';
import { CartError } from '../lib/http';
import { catalogueSnapshot, isVisible } from '../lib/catalogue-snapshot';
import type { SavedCollection } from '../lib/catalogue-snapshot';
import { fetchAll } from '../lib/fetch-all';

const app = new Hono<AppEnv>();

const deferOf = (c: any) => (p: Promise<unknown>) => {
  try {
    c.executionCtx.waitUntil(p);
  } catch {
    // No execution context (tests).
  }
};

function toCollection(k: SavedCollection, visibleIds: Set<string>, imageOf: Map<string, string>) {
  const shown = k.productIds.filter(id => visibleIds.has(id));
  return {
    id: k.id,
    name: k.name,
    description: k.description ?? null,
    // Its own picture, or the first piece's photo until it has one.
    image: k.image || (shown[0] ? imageOf.get(shown[0]) ?? null : null),
    seoTitle: k.seo_title ?? null,
    seoDescription: k.seo_description ?? null,
    comboId: k.combo_id ?? null,
    active: k.active,
    sort: k.sort,
    productCount: shown.length,
  };
}

/** The collections on show, with how many pieces each holds. */
app.get('/api/collections', async c => {
  const snapshot = await catalogueSnapshot(c.env, deferOf(c));
  const visible = snapshot.rows.filter(isVisible);
  const ids = new Set(visible.map(r => r.id));
  const imageOf = new Map(visible.map(r => [r.id, r.image]));
  const list = snapshot.collections
    .filter(k => k.active)
    .map(k => toCollection(k, ids, imageOf))
    .filter(k => k.productCount > 0);
  return c.json(list, 200, { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' });
});

/** One collection and its pieces, in the order the shop arranged them. */
app.get('/api/collections/:id', async c => {
  const snapshot = await catalogueSnapshot(c.env, deferOf(c));
  const k = snapshot.collections.find(x => x.id === c.req.param('id') && x.active);
  if (!k) return c.json({ error: 'Collection not found' }, 404);
  const visible = snapshot.rows.filter(isVisible);
  const byId = new Map(visible.map(r => [r.id, r]));
  const products = k.productIds.map(id => byId.get(id)).filter(Boolean).map(rowToProduct);
  return c.json(
    { ...toCollection(k, new Set(byId.keys()), new Map(visible.map(r => [r.id, r.image]))), products },
    200,
    { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' }
  );
});

// ---------------------------------------------------------------- the panel

/** Every collection, hidden ones too, with the ids of all its pieces. */
app.get('/api/admin/collections', requireAdmin, async c => {
  const snapshot = await catalogueSnapshot(c.env, deferOf(c));
  const ids = new Set(snapshot.rows.map(r => r.id));
  return c.json(
    snapshot.collections.map(k => ({
      ...toCollection(k, ids, new Map(snapshot.rows.map(r => [r.id, r.image]))),
      productIds: k.productIds.filter(id => ids.has(id)),
    })),
    200,
    { 'Cache-Control': 'no-store' }
  );
});

function collectionPatch(body: any): Record<string, unknown> {
  const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max) || null;
  const row: Record<string, unknown> = {};
  if (body.name !== undefined) {
    const name = String(body.name ?? '').trim().slice(0, 80);
    if (!name) throw new CartError('A collection needs a name');
    row.name = name;
  }
  if (body.description !== undefined) row.description = text(body.description, 2000);
  if (body.image !== undefined) row.image = text(body.image, 500);
  if (body.seoTitle !== undefined) row.seo_title = text(body.seoTitle, 120);
  if (body.seoDescription !== undefined) row.seo_description = text(body.seoDescription, 320);
  if (body.comboId !== undefined) row.combo_id = text(body.comboId, 80);
  if (body.active !== undefined) row.active = body.active !== false;
  if (body.sort !== undefined) row.sort = Math.floor(Number(body.sort) || 0);
  row.updated_at = new Date().toISOString();
  return row;
}

app.post('/api/admin/collections', requireAdmin, async c => {
  const body = await c.req.json().catch(() => ({}));
  const row = collectionPatch({ ...body, name: body?.name ?? '' });
  const id = cleanSlug(body?.id || body?.name);
  if (!id) throw new CartError('The collection name must contain letters or numbers');
  const { data, error } = await getDb(c.env).from('collections').insert({ ...row, id }).select('*').single();
  if (error?.code === '23505') return c.json({ error: `A collection with the address /collections/${id} already exists` }, 409);
  if (error) throw new Error(error.message);
  return c.json(data, 201);
});

app.put('/api/admin/collections/:id', requireAdmin, async c => {
  const body = await c.req.json().catch(() => ({}));
  const { data, error } = await getDb(c.env)
    .from('collections')
    .update(collectionPatch(body))
    .eq('id', c.req.param('id'))
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Collection not found' }, 404);
  return c.json(data);
});

/** Removes the collection only. Its pieces stay in the shop, untouched. */
app.delete('/api/admin/collections/:id', requireAdmin, async c => {
  const { data, error } = await getDb(c.env)
    .from('collections')
    .delete()
    .eq('id', c.req.param('id'))
    .select('id')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Collection not found' }, 404);
  return c.json({ id: data.id });
});

/**
 * Sets exactly which pieces are in a collection, in this order. With
 * `sortByName`, they are put in name order instead.
 */
app.put('/api/admin/collections/:id/products', requireAdmin, async c => {
  const body = await c.req.json<{ productIds?: unknown; sortByName?: boolean }>().catch(() => ({} as any));
  if (!Array.isArray(body.productIds)) throw new CartError('productIds must be a list');
  const collectionId = c.req.param('id');
  const db = getDb(c.env);
  let ids = [...new Set(body.productIds.map((x: unknown) => String(x)).filter(Boolean))] as string[];
  if (ids.length > 5000) throw new CartError('A collection can hold at most 5,000 pieces');

  if (body.sortByName && ids.length > 0) {
    const snapshot = await catalogueSnapshot(c.env, deferOf(c));
    const nameOf = new Map(snapshot.rows.map(r => [r.id, String(r.name ?? '').toLowerCase()]));
    ids = [...ids].sort((a, b) => (nameOf.get(a) ?? '').localeCompare(nameOf.get(b) ?? '') || a.localeCompare(b));
  }

  const { data: exists } = await db.from('collections').select('id').eq('id', collectionId).maybeSingle();
  if (!exists) return c.json({ error: 'Collection not found' }, 404);

  // Written first and trimmed after, so a failure part-way never empties the shelf.
  for (let i = 0; i < ids.length; i += 500) {
    const { error } = await db.from('collection_products').upsert(
      ids.slice(i, i + 500).map((product_id, n) => ({ collection_id: collectionId, product_id, position: i + n + 1 })),
      { onConflict: 'collection_id,product_id' }
    );
    if (error) {
      if (error.code === '23503') throw new CartError('One of these pieces no longer exists. Reload and try again.');
      throw new Error(error.message);
    }
  }
  const current = await fetchAll<any>((from, to) =>
    db.from('collection_products').select('product_id').eq('collection_id', collectionId).order('product_id').range(from, to)
  );
  const keep = new Set(ids);
  const gone = current.map((r: any) => r.product_id).filter((id: string) => !keep.has(id));
  for (let i = 0; i < gone.length; i += 200) {
    const { error } = await db
      .from('collection_products')
      .delete()
      .eq('collection_id', collectionId)
      .in('product_id', gone.slice(i, i + 200));
    if (error) throw new Error(error.message);
  }
  return c.json({ id: collectionId, productIds: ids });
});

export default app;
