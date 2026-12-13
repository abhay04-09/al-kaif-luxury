import { Hono } from 'hono';
import { getDb, productToRow } from '../lib/db';
import { hashPassword } from '../lib/passwords';
import { SEED_PRODUCTS } from '../data/seedProducts';
import type { AppEnv } from '../lib/http';

const app = new Hono<AppEnv>();

// ---------------------------------------------------------------- one-time setup

// Creates the admin account (from ADMIN_EMAIL / ADMIN_PASSWORD secrets) and seeds
// the product catalogue if the tables are empty. Safe to call repeatedly.
app.post('/api/setup/init', async c => {
  // This route touches the database without a session, so it is closed unless
  // a secret is both configured and presented. It was open to the world, which
  // it did not need to be to do its one job.
  const offered = c.req.header('X-Setup-Secret') ?? c.req.query('secret') ?? '';
  if (!c.env.SETUP_SECRET || offered !== c.env.SETUP_SECRET) {
    return c.json({ error: 'Not found' }, 404);
  }

  const db = getDb(c.env);
  const result: Record<string, unknown> = {};

  const { data: admin } = await db.from('users').select('id').eq('role', 'admin').limit(1).maybeSingle();
  if (!admin) {
    if (!c.env.ADMIN_EMAIL || !c.env.ADMIN_PASSWORD) {
      return c.json({ error: 'ADMIN_EMAIL and ADMIN_PASSWORD secrets are not set' }, 500);
    }
    const { error } = await db.from('users').insert({
      name: 'AL-KAIFF Master Admin',
      email: c.env.ADMIN_EMAIL.trim().toLowerCase(),
      password_hash: await hashPassword(c.env.ADMIN_PASSWORD),
      role: 'admin',
    });
    if (error) throw new Error(error.message);
    result.adminCreated = true;
  } else {
    result.adminCreated = false;
  }

  const { count: categoryCount, error: catCheckErr } = await db
    .from('categories')
    .select('id', { count: 'exact', head: true });
  if (catCheckErr) throw new Error(`categories table missing? Run migrations/001_categories.sql (${catCheckErr.message})`);
  if (!categoryCount) {
    const defaults = [
      { id: 'jewellery', name: 'Fine Jewellery', parent_id: null, sort: 1 },
      { id: 'necklaces', name: 'Necklaces', parent_id: 'jewellery', sort: 1 },
      { id: 'rings', name: 'Rings', parent_id: 'jewellery', sort: 2 },
      { id: 'bangles', name: 'Bangles & Bracelets', parent_id: 'jewellery', sort: 3 },
      { id: 'earrings', name: 'Earrings', parent_id: 'jewellery', sort: 4 },
      { id: 'perfumes', name: 'Bespoke Perfumes', parent_id: null, sort: 2 },
      { id: 'attar', name: 'Pure Attar', parent_id: 'perfumes', sort: 1 },
      { id: 'eau-de-parfum', name: 'Eau de Parfum', parent_id: 'perfumes', sort: 2 },
      { id: 'watches', name: 'Royal Timepieces', parent_id: null, sort: 3 },
      { id: 'mens-watches', name: "Men's Watches", parent_id: 'watches', sort: 1 },
      { id: 'womens-watches', name: "Women's Watches", parent_id: 'watches', sort: 2 },
    ];
    const { error } = await db.from('categories').insert(defaults);
    if (error) throw new Error(error.message);
    result.categoriesSeeded = defaults.length;
  } else {
    result.categoriesSeeded = 0;
  }

  // Demo products are only inserted when explicitly asked for (?seed=demo).
  // Without this guard, an empty catalogue would be re-filled with sample data.
  if (c.req.query('seed') === 'demo') {
    const { count } = await db.from('products').select('id', { count: 'exact', head: true });
    if (!count) {
      const { error } = await db.from('products').insert(
        SEED_PRODUCTS.map(p =>
          productToRow({
            ...p,
            subtitle: p.subtitle ?? '',
            subcategory: p.subcategory ?? null,
            secondaryImages: p.secondaryImages ?? [],
            featured: p.featured ?? false,
            isNewArrival: p.isNewArrival ?? false,
            inStock: p.inStock ?? true,
            specifications: p.specifications ?? {},
            artisanStory: p.artisanStory ?? '',
            sku: p.sku ?? '',
          })
        )
      );
      if (error) throw new Error(error.message);
      result.productsSeeded = SEED_PRODUCTS.length;
    }
  }

  return c.json({ message: 'Setup complete', ...result });
});


export default app;
