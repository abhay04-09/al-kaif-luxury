import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { AppEnv } from './lib/http';
import { CartError } from './lib/http';
import { currentUser } from './lib/auth';
import { clearCatalogue } from './lib/catalogue-cache';
import { catalogueChanged } from './lib/catalogue-snapshot';
import authRoutes from './routes/auth';
import catalogRoutes from './routes/catalog';
import storeSettingsRoutes from './routes/store-settings';
import combosRoutes from './routes/combos';
import ordersRoutes from './routes/orders';
import paymentsRoutes from './routes/payments';
import miscRoutes from './routes/misc';
import imagesRoutes from './routes/images';
import setupRoutes from './routes/setup';
import collectionsRoutes from './routes/collections';
import importRoutes from './routes/import';
import marketplaceRoutes from './routes/marketplace';
import couponsRoutes from './routes/coupons';
import storeReviewsRoutes from './routes/store-reviews';

const app = new Hono<AppEnv>();

/**
 * Who may call this API from a browser.
 *
 * It used to be everyone. The admin panel keeps its token in localStorage, so
 * any page a maison administrator happened to open could talk to this API in
 * their name. Images stay open — they are meant to be hot-linked by the shop.
 */
const ALLOWED_ORIGINS = [
  'https://www.alkaif.in',
  'https://alkaif.in',
  // The storefront on Cloudflare Workers.
  'https://al-kaiff-store.adpatel8376.workers.dev',
  'https://al-kaiff-admin.pages.dev',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:5173',
];

app.use(
  '*',
  cors({
    origin: origin => {
      if (!origin) return undefined; // curl, server-to-server, webhooks
      if (ALLOWED_ORIGINS.includes(origin)) return origin;
      // Every preview build of the admin panel gets its own subdomain.
      if (/^https:\/\/[a-z0-9-]+\.al-kaiff-admin\.pages\.dev$/.test(origin)) return origin;
      return undefined;
    },
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);



/**
 * Writes that cannot change the catalogue. Everything else that succeeds —
 * product, price, category, offer and band edits, and every order or order
 * status change, which moves stock — throws the saved catalogue away.
 * (Signing in must not: each sign-in would read the whole catalogue again.)
 */
const LEAVES_CATALOGUE = [
  '/api/auth/',
  '/api/newsletter',
  '/api/shipping/',
  '/api/payments/razorpay/order',
  '/api/uploads',
  '/api/images/',
  '/api/users/',
  '/api/cart/',
  '/api/store-reviews',
  '/api/admin/store-reviews',
  '/api/admin/coupons',
];

app.use('*', async (c, next) => {
  await next();
  const method = c.req.method;
  if (method === 'GET' || method === 'OPTIONS' || method === 'HEAD') return;
  if (c.res.status >= 400) return;
  if (LEAVES_CATALOGUE.some(prefix => c.req.path.startsWith(prefix))) return;
  clearCatalogue();
  catalogueChanged(c.env, p => {
    try {
      c.executionCtx.waitUntil(p);
    } catch {
      // No execution context (tests).
    }
  });
});

app.onError((err, c) => {
  if (err instanceof CartError) {
    return c.json({ error: err.message }, 400);
  }
  console.error('API error:', err);
  // Administrators get the real reason — a generic message makes a broken save
  // impossible to diagnose from the panel. Anyone else gets nothing: database
  // messages name tables, columns and constraints. Sending any token used to be
  // enough to see them; now the token has to have been checked as an admin's.
  const detail = currentUser(c)?.role === 'admin' ? err.message : undefined;
  return c.json({ error: detail || 'Something went wrong on the server' }, 500);
});

// ---------------------------------------------------------------- health

app.get('/api/health', c =>
  c.json({ status: 'ok', brand: 'AL-KAIFF', timestamp: new Date().toISOString() })
);


app.route('/', authRoutes);
app.route('/', catalogRoutes);
app.route('/', storeSettingsRoutes);
app.route('/', combosRoutes);
app.route('/', ordersRoutes);
app.route('/', paymentsRoutes);
app.route('/', miscRoutes);
app.route('/', imagesRoutes);
app.route('/', setupRoutes);
app.route('/', collectionsRoutes);
app.route('/', importRoutes);
app.route('/', marketplaceRoutes);
app.route('/', couponsRoutes);
app.route('/', storeReviewsRoutes);

export default app;
