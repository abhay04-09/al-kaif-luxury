import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { AppEnv } from './lib/http';
import { CartError } from './lib/http';
import authRoutes from './routes/auth';
import catalogRoutes from './routes/catalog';
import storeSettingsRoutes from './routes/store-settings';
import reviewsRoutes from './routes/reviews';
import combosRoutes from './routes/combos';
import ordersRoutes from './routes/orders';
import paymentsRoutes from './routes/payments';
import miscRoutes from './routes/misc';
import imagesRoutes from './routes/images';
import setupRoutes from './routes/setup';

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



app.onError((err, c) => {
  if (err instanceof CartError) {
    return c.json({ error: err.message }, 400);
  }
  console.error('API error:', err);
  // Admin routes get the real reason — a generic message makes a broken save
  // impossible to diagnose from the panel.
  const detail = c.req.header('Authorization') ? err.message : undefined;
  return c.json({ error: detail || 'Something went wrong on the server' }, 500);
});

// ---------------------------------------------------------------- health

app.get('/api/health', c =>
  c.json({ status: 'ok', brand: 'AL-KAIFF', timestamp: new Date().toISOString() })
);


app.route('/', authRoutes);
app.route('/', catalogRoutes);
app.route('/', storeSettingsRoutes);
app.route('/', reviewsRoutes);
app.route('/', combosRoutes);
app.route('/', ordersRoutes);
app.route('/', paymentsRoutes);
app.route('/', miscRoutes);
app.route('/', imagesRoutes);
app.route('/', setupRoutes);

export default app;
