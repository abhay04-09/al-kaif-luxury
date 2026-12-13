import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/index';
import { createToken } from '../src/lib/auth';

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

afterEach(() => vi.unstubAllGlobals());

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

  it('caches the public catalogue and serves the slim card view', async () => {
    const products = vi.fn((url: URL) =>
      url.pathname === '/rest/v1/products'
        ? json([
            {
              id: 'p1', name: 'Ring', category: 'jewellery', price_inr: 499, price_usd: 6, image: 'a.jpg',
              in_stock: true, archived: false, material: 'Brass', created_at: '2026-01-01',
            },
          ])
        : undefined
    );
    database(products, url =>
      url.pathname === '/rest/v1/settings' ? json([]) : undefined
    );
    const first = await app.request('/api/products?view=card', {}, env);
    expect(first.status).toBe(200);
    const body = await first.json();
    expect(body[0].specifications).toEqual({ material: 'Brass' });
    expect(products.mock.calls.some(([u]) => String((u as URL).searchParams.get('select')).includes('description'))).toBe(false);

    const second = await app.request('/api/products?view=card', {}, env);
    expect(second.headers.get('X-Catalogue-Cache')).toBe('HIT');
  });
});
