import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/index';
import { createToken } from '../src/lib/auth';
import { clearCatalogue } from '../src/lib/catalogue-cache';
import { forgetCatalogueMemory } from '../src/lib/catalogue-snapshot';

const env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  JWT_SECRET: 'test-secret',
} as any;

type Handler = (url: URL, init: RequestInit) => Response | undefined;

/** Stands in for Supabase: each handler may answer a request, first match wins. */
function database(...handlers: Handler[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
      for (const h of handlers) {
        const res = h(url, init);
        if (res) return res;
      }
      return new Response(JSON.stringify({ message: `unexpected ${url.pathname}` }), { status: 500 });
    })
  );
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** The account row readToken looks up. */
const account = (role: string, token_version: number): Handler => url =>
  url.pathname === '/rest/v1/users' && url.searchParams.get('select') === 'role,token_version'
    ? json([{ role, token_version }])
    : undefined;

const bearer = async (role: 'customer' | 'admin', ver = 0) =>
  `Bearer ${await createToken({ id: 'u1', email: 'a@b.c', name: 'A', role, token_version: ver }, env.JWT_SECRET)}`;

afterEach(() => {
  vi.unstubAllGlobals();
  forgetCatalogueMemory();
  clearCatalogue();
});

describe('API', () => {
  it('answers the health check', async () => {
    const res = await app.request('/api/health', {}, env);
    expect(res.status).toBe(200);
  });

  it('no longer lets a client cancel an order', async () => {
    database(account('customer', 0));
    const res = await app.request(
      '/api/orders/AK1001/cancel',
      { method: 'POST', headers: { Authorization: await bearer('customer') } },
      env
    );
    expect(res.status).toBe(404);
  });

  it('refuses a token issued before the account was signed out everywhere', async () => {
    database(account('customer', 1));
    const res = await app.request('/api/orders', { headers: { Authorization: await bearer('customer', 0) } }, env);
    expect(res.status).toBe(401);
  });

  it('takes the role from the database, not from the token', async () => {
    database(account('customer', 0));
    const res = await app.request('/api/users', { headers: { Authorization: await bearer('admin') } }, env);
    expect(res.status).toBe(403);
  });

  it('hides database errors from customers but shows them to admins', async () => {
    const broken: Handler = url =>
      url.pathname === '/rest/v1/orders' ? json({ message: 'relation "orders" secret detail' }, 500) : undefined;

    database(account('customer', 0), broken);
    let res = await app.request('/api/orders', { headers: { Authorization: await bearer('customer') } }, env);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret detail');

    database(account('admin', 0), broken);
    res = await app.request('/api/orders', { headers: { Authorization: await bearer('admin') } }, env);
    expect(JSON.stringify(await res.json())).toContain('secret detail');
  });

  it('refuses cash on delivery to an account it has been switched off for', async () => {
    database(
      account('customer', 0),
      url => (url.pathname === '/rest/v1/rpc/rate_hit' ? json(true) : undefined),
      url =>
        url.pathname === '/rest/v1/users' && url.searchParams.get('select') === 'cod_disabled'
          ? json([{ cod_disabled: true }])
          : undefined
    );
    const res = await app.request(
      '/api/orders',
      {
        method: 'POST',
        headers: { Authorization: await bearer('customer'), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentMethod: 'COD',
          customerName: 'A',
          customerPhone: '9999999999',
          shippingAddress: { addressLine1: 'Flat 1', addressLine2: 'Main Road', pincode: '396191' },
          items: [{ productId: 'p1', quantity: 1 }],
          // Charges from someone else's card checkout must be ignored.
          payment: { razorpay_order_id: 'order_x' },
        }),
      },
      env
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Cash on delivery is not available/);
  });

  it('cuts every list from one read of the catalogue, and serves the slim card view', async () => {
    const products = vi.fn((url: URL) =>
      url.pathname === '/rest/v1/products' ? json(catalogue) : undefined
    );
    database(products, url => (url.pathname === '/rest/v1/settings' ? json([]) : undefined));

    const first = await app.request('/api/products?view=card', {}, env);
    expect(first.status).toBe(200);
    const body = await first.json();
    expect(body.map((p: any) => p.id)).toEqual(['p1', 'p2']);
    expect(body[0].specifications).toEqual({ material: 'Brass' });
    expect(body[0].description ?? '').toBe('');

    const second = await app.request('/api/products?view=card', {}, env);
    expect(second.headers.get('X-Catalogue-Cache')).toBe('HIT');

    // Other filters come from the same copy: Supabase is not asked again.
    const rings = await (await app.request('/api/products?subcategory=rings', {}, env)).json();
    expect(rings.map((p: any) => p.id)).toEqual(['p1']);
    const found = await (await app.request('/api/products?search=GOLD', {}, env)).json();
    expect(found.map((p: any) => p.id)).toEqual(['p2']);
    expect(products.mock.calls.filter(([u]) => (u as URL).pathname === '/rest/v1/products')).toHaveLength(1);
  });

  it('keeps the catalogue in R2, and drops it after a change but not after a sign-in', async () => {
    const bucket = fakeBucket();
    const withBucket = { ...env, IMAGES: bucket };
    const products = vi.fn((url: URL, init: RequestInit) =>
      url.pathname === '/rest/v1/products' && (init.method ?? 'GET') === 'GET' ? json(catalogue) : undefined
    );
    database(
      products,
      url => (url.pathname === '/rest/v1/settings' ? json([]) : undefined),
      account('admin', 0),
      (url, init) =>
        url.pathname === '/rest/v1/products' && init.method === 'PATCH' ? json(catalogue[0]) : undefined
    );
    const reads = () => products.mock.calls.filter(([u, i]) => (u as URL).pathname === '/rest/v1/products' && ((i as RequestInit)?.method ?? 'GET') === 'GET').length;

    await app.request('/api/products?featured=true', {}, withBucket);
    await flush();
    expect(bucket.has('cache/catalogue-v2.json')).toBe(true);
    expect(reads()).toBe(1);

    // A new instance (empty memory) reads the copy from R2, not Supabase.
    forgetCatalogueMemory();
    clearCatalogue();
    await app.request('/api/products?featured=true', {}, withBucket);
    expect(reads()).toBe(1);

    // The public image route will not hand the copy out.
    expect((await app.request('/api/images/cache/catalogue-v2.json', {}, withBucket)).status).toBe(404);

    // A sign-in attempt changes nothing.
    await app.request('/api/auth/login', { method: 'POST', body: '{}' , headers: { 'Content-Type': 'application/json' } }, withBucket);
    expect(bucket.has('cache/catalogue-changed')).toBe(false);

    // An admin edit marks every earlier copy stale, here and on other instances.
    const edit = await app.request(
      '/api/products/p1',
      { method: 'PUT', body: JSON.stringify({ name: 'Ring II' }), headers: { 'Content-Type': 'application/json', Authorization: await bearer('admin') } },
      withBucket
    );
    expect(edit.status).toBe(200);
    await flush();
    expect(bucket.has('cache/catalogue-changed')).toBe(true);
    await flush();
    forgetCatalogueMemory();
    clearCatalogue();
    await app.request('/api/products?featured=true', {}, withBucket);
    expect(reads()).toBe(2);
  });
});

const catalogue = [
  {
    id: 'p1', name: 'Ring', subcategory: 'rings', category: 'jewellery', price_inr: 499, price_usd: 6,
    image: 'a.jpg', in_stock: true, archived: false, featured: true, description: 'A long story',
    specifications: { material: 'Brass', finish: 'Matte' }, created_at: '2026-02-01',
  },
  {
    id: 'p2', name: 'Gold chain', subcategory: 'chains', category: 'jewellery', price_inr: 899, price_usd: 11,
    image: 'b.jpg', in_stock: true, archived: false, featured: false, description: '',
    specifications: {}, created_at: '2026-01-01',
  },
];

/** Enough of an R2 bucket for the catalogue copy. */
function fakeBucket() {
  const store = new Map<string, string>();
  const object = (text: string) => ({ text: async () => text, json: async () => JSON.parse(text) });
  return {
    has: (k: string) => store.has(k),
    set: (k: string, v: string) => store.set(k, v),
    get: async (k: string) => (store.has(k) ? object(store.get(k)!) : null),
    put: async (k: string, v: string) => {
      store.set(k, v);
    },
  };
}

/** Lets saves started after the answer finish. */
const flush = () => new Promise(r => setTimeout(r, 10));
