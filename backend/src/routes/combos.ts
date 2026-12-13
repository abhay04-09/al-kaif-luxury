import { Hono } from 'hono';
import { getDb } from '../lib/db';
import { requireAdmin } from '../lib/auth';
import { comboToRow, inPool, rowToCombo } from '../lib/combos';
import type { Combo, PoolProduct } from '../lib/combos';
import type { AppEnv } from '../lib/http';
import { fetchAll } from '../lib/fetch-all';

const app = new Hono<AppEnv>();

// ---------------------------------------------------------------- combos

/** Every piece that could be part of a combo: on sale, and not archived. */
async function poolCandidates(
  db: ReturnType<typeof getDb>,
  { inStockOnly }: { inStockOnly: boolean }
): Promise<PoolProduct[]> {
  // Every piece: Supabase stops at 1,000 rows however high the limit is set.
  const data = await fetchAll<any>((from, to) => {
    let query = db
      .from('products')
      .select('id, category, subcategory, price_inr, in_stock, archived')
      .eq('archived', false);
    if (inStockOnly) query = query.eq('in_stock', true);
    return query.order('id', { ascending: true }).range(from, to);
  });
  return data.map((r: any) => ({
    id: r.id,
    category: r.category ?? null,
    subcategory: r.subcategory ?? null,
    priceINR: Number(r.price_inr),
  }));
}

/**
 * The combos on offer, each with the pieces the client may choose from.
 *
 * Public. A combo with fewer pieces on the shelf than it asks the client to
 * pick cannot be bought, so it is left out rather than shown and then refused.
 */
app.get('/api/combos', async c => {
  const db = getDb(c.env);
  const { data, error } = await db
    .from('combos')
    .select('*')
    .eq('active', true)
    .order('sort', { ascending: true })
    .order('created_at', { ascending: false });
  // Until migration 021 has been run there is no table. The shop simply has no
  // offers yet; it must not be taken down for lack of one.
  if (error && /combos/i.test(error.message)) return c.json([]);
  if (error) throw new Error(error.message);

  const pool = await poolCandidates(db, { inStockOnly: true });
  const combos = (data ?? []).map(rowToCombo).map(combo => ({
    ...combo,
    productIds: pool.filter(p => inPool(combo, p)).map(p => p.id),
  }));
  return c.json(combos.filter(combo => combo.productIds.length >= combo.pieces));
});

/** Everything, for the panel — inactive and short-stocked combos included. */
app.get('/api/combos/admin', requireAdmin, async c => {
  const db = getDb(c.env);
  const { data, error } = await db
    .from('combos')
    .select('*')
    .order('sort', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);

  const pool = await poolCandidates(db, { inStockOnly: true });
  return c.json(
    (data ?? []).map(rowToCombo).map(combo => {
      const mine = pool.filter(p => inPool(combo, p));
      const prices = mine.map(p => p.priceINR).sort((a, b) => a - b);
      const cheapest = prices.slice(0, combo.pieces).reduce((a, b) => a + b, 0);
      const dearest = prices.slice(-combo.pieces).reduce((a, b) => a + b, 0);
      return {
        ...combo,
        // What the panel needs to say whether the offer makes sense.
        available: mine.length,
        cheapestWorthINR: prices.length >= combo.pieces ? cheapest : null,
        dearestWorthINR: prices.length >= combo.pieces ? dearest : null,
      };
    })
  );
});

app.post('/api/combos', requireAdmin, async c => {
  const body = await c.req.json().catch(() => ({}));
  const { row, problem } = comboToRow(body, { partial: false });
  if (problem) return c.json({ error: problem }, 400);

  const { data, error } = await getDb(c.env)
    .from('combos')
    .insert({ ...row, id: `cmb-${Date.now()}-${Math.floor(Math.random() * 1000)}` })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Could not save the combo');
  return c.json(rowToCombo(data), 201);
});

app.put('/api/combos/:id', requireAdmin, async c => {
  const body = await c.req.json().catch(() => ({}));
  const { row, problem } = comboToRow(body, { partial: true });
  if (problem) return c.json({ error: problem }, 400);

  const { data, error } = await getDb(c.env)
    .from('combos')
    .update({ ...row, updated_at: new Date().toISOString() })
    .eq('id', c.req.param('id'))
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Combo not found' }, 404);
  return c.json(rowToCombo(data));
});

app.delete('/api/combos/:id', requireAdmin, async c => {
  const { data, error } = await getDb(c.env)
    .from('combos')
    .delete()
    .eq('id', c.req.param('id'))
    .select('id')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Combo not found' }, 404);
  return c.json({ success: true });
});

/** Public: the offers running now, so the shop can show them. */

export default app;
