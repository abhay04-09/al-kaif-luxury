import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/index';
import { createToken } from '../src/lib/auth';
import { applyCoupon, shareOut } from '../src/lib/coupons';
import type { Coupon } from '../src/lib/coupons';
import { normaliseStatus, statusFromCourier, progressOf } from '../src/lib/statuses';
import { signParams, isOurPhoto } from '../src/lib/cloudinary';
import { forgetCatalogueMemory } from '../src/lib/catalogue-snapshot';
import { clearCatalogue } from '../src/lib/catalogue-cache';

const coupon = (over: Partial<Coupon> = {}): Coupon => ({
  id: 'c1', code: 'SAVE10', kind: 'percent', value: 10, maxDiscountINR: null, minCartINR: 0,
  startsAt: null, expiresAt: null, totalLimit: null, perCustomerLimit: null, usedCount: 0,
  combineOffers: false, combineCombos: false, active: true, ...over,
});
const line = (price: number, quantity: number, kind: 'plain' | 'offer' | 'combo' = 'plain') => ({
  kind, quantity, product: { name: `P${price}`, priceINR: price, priceUSD: 0 },
});
const paid = (lines: { quantity: number; product: { priceINR: number } }[]) =>
  lines.reduce((n, l) => n + l.product.priceINR * l.quantity, 0);

describe('coupons', () => {
  it('shares a discount out in whole rupees that add up exactly', () => {
    expect(shareOut(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(shareOut(0, [5, 5])).toEqual([0, 0]);
  });

  it('takes 10% off, keeps whole-rupee prices, and the bag adds up', () => {
    const { lines, discountINR } = applyCoupon([line(299, 3), line(499, 1)], coupon());
    expect(discountINR).toBe(Math.floor((299 * 3 + 499) * 0.1));
    expect(paid(lines)).toBe(299 * 3 + 499 - discountINR);
    expect(lines.every(l => Number.isInteger(l.product.priceINR))).toBe(true);
    expect(lines[0].product.name).toContain('Coupon SAVE10');
  });

  it('leaves offer and combo pieces alone unless the coupon allows them', () => {
    const { discountINR } = applyCoupon([line(500, 1), line(500, 1, 'offer'), line(500, 1, 'combo')], coupon());
    expect(discountINR).toBe(50);
    const all = applyCoupon([line(500, 1), line(500, 1, 'offer'), line(500, 1, 'combo')],
      coupon({ combineOffers: true, combineCombos: true }));
    expect(all.discountINR).toBe(150);
    expect(() => applyCoupon([line(500, 1, 'offer')], coupon())).toThrow(/already on offer/);
  });

  it('respects the minimum bag, the cap and a flat amount', () => {
    expect(() => applyCoupon([line(200, 1)], coupon({ minCartINR: 499 }))).toThrow(/at least ₹499/);
    expect(applyCoupon([line(5000, 1)], coupon({ maxDiscountINR: 100 })).discountINR).toBe(100);
    expect(applyCoupon([line(80, 1)], coupon({ kind: 'flat', value: 150 })).discountINR).toBe(80);
  });
});

describe('order statuses', () => {
  it('reads old names as the new ones', () => {
    expect(normaliseStatus('Placed')).toBe('Unfulfilled');
    expect(normaliseStatus('In Process')).toBe('Unfulfilled');
    expect(normaliseStatus('Shipped')).toBe('Pickup Pending');
    expect(normaliseStatus('Out for Delivery')).toBe('In Transit');
    expect(normaliseStatus('RTO')).toBe('RTO');
  });

  it('understands courier scans', () => {
    expect(statusFromCourier('Shipment Picked Up')).toBe('In Transit');
    expect(statusFromCourier('Out For Delivery')).toBe('In Transit');
    expect(statusFromCourier('Delivered')).toBe('Delivered');
    expect(statusFromCourier('Undelivered - customer not available')).toBe(null);
    expect(statusFromCourier('RTO Initiated')).toBe('RTO');
    expect(progressOf('In Transit')).toBeGreaterThan(progressOf('Pickup Pending'));
  });
});

describe('cloudinary', () => {
  it('signs parameters the way Cloudinary documents it', async () => {
    // Example from Cloudinary's "Generating authentication signatures" docs.
    const sig = await signParams(
      { eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop', public_id: 'sample_image', timestamp: '1315060510' },
      'abcd'
    );
    expect(sig).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });

  it('accepts only photos from the shop folder', () => {
    const env = { CLOUDINARY_CLOUD_NAME: 'shop' } as any;
    expect(isOurPhoto(env, 'https://res.cloudinary.com/shop/image/upload/v1/alkaif-reviews/abc.jpg', 'alkaif-reviews/abc')).toBe(true);
    expect(isOurPhoto(env, 'https://evil.example/x.jpg', 'alkaif-reviews/abc')).toBe(false);
    expect(isOurPhoto(env, 'https://res.cloudinary.com/other/image/upload/v1/alkaif-reviews/abc.jpg', 'alkaif-reviews/abc')).toBe(false);
  });
});

// ---------------------------------------------------------------- through the API

const env = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 's', JWT_SECRET: 'test-secret' } as any;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
type Handler = (url: URL, init: RequestInit) => Response | undefined;
function database(...handlers: Handler[]) {
  const calls: { url: URL; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: any, init: RequestInit = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url ?? String(input));
    calls.push({ url, init });
    for (const h of handlers) {
      const res = h(url, init);
      if (res) return res;
    }
    return json({ message: `unexpected ${url.pathname}` }, 500);
  }));
  return calls;
}
const admin: Handler = url =>
  url.pathname === '/rest/v1/users' && url.searchParams.get('select') === 'role,token_version'
    ? json([{ role: 'admin', token_version: 0 }]) : undefined;
const bearer = async () =>
  `Bearer ${await createToken({ id: 'u1', email: 'a@b.c', name: 'A', role: 'admin', token_version: 0 }, env.JWT_SECRET)}`;

const rows = [
  { id: 'p1', slug: 'gold-ring', name: 'Gold Ring', category: 'jewellery', subcategory: 'rings', price_inr: 299, image: 'a.jpg', archived: false, in_stock: true, sku: 'R1', created_at: '2026-02-01' },
  { id: 'p2', slug: 'new-chain', name: 'New Chain', category: 'jewellery', subcategory: 'chain', price_inr: 499, image: '', archived: false, in_stock: true, sku: 'C1', created_at: '2026-01-01' },
];
const catalogueDb: Handler = (url, init) => {
  if ((init.method ?? 'GET') !== 'GET') return undefined;
  if (url.pathname === '/rest/v1/products') return json(rows);
  if (url.pathname === '/rest/v1/collections') return json([{ id: 'bridal', name: 'Bridal', active: true, sort: 1 }]);
  if (url.pathname === '/rest/v1/collection_products') return json([
    { collection_id: 'bridal', product_id: 'p2', position: 1 },
    { collection_id: 'bridal', product_id: 'p1', position: 2 },
  ]);
  if (url.pathname === '/rest/v1/settings') return json([]);
  return undefined;
};

afterEach(() => {
  vi.unstubAllGlobals();
  forgetCatalogueMemory();
  clearCatalogue();
});

describe('catalogue v2', () => {
  it('hides a piece with no photo from customers, but not from the panel', async () => {
    database(catalogueDb, admin);
    const shop = await (await app.request('/api/products', {}, env)).json();
    expect(shop.map((p: any) => p.id)).toEqual(['p1']);
    expect((await app.request('/api/products/p2', {}, env)).status).toBe(404);
    const panel = await (await app.request('/api/admin/products', { headers: { Authorization: await bearer() } }, env)).json();
    expect(panel.map((p: any) => [p.id, p.collectionIds])).toEqual([['p1', ['bridal']], ['p2', ['bridal']]]);
  });

  it('serves collections and finds a piece by its address, or by an old one', async () => {
    database(catalogueDb, url =>
      url.pathname === '/rest/v1/product_slug_redirects' ? json(url.searchParams.get('slug') === 'eq.old-ring' ? { product_id: 'p1' } : null) : undefined);
    const list = await (await app.request('/api/collections', {}, env)).json();
    expect(list).toMatchObject([{ id: 'bridal', productCount: 1, image: 'a.jpg' }]);
    const one = await (await app.request('/api/collections/bridal', {}, env)).json();
    expect(one.products.map((p: any) => p.id)).toEqual(['p1']);
    expect(await (await app.request('/api/products/by-slug/gold-ring', {}, env)).json()).toMatchObject({ product: { id: 'p1' } });
    expect(await (await app.request('/api/products/by-slug/old-ring', {}, env)).json()).toEqual({ redirectTo: 'gold-ring' });
    expect((await app.request('/api/products/by-slug/nothing', {}, env)).status).toBe(404);
  });

  it('lists every problem in an Excel import before saving anything', async () => {
    const calls = database(admin, (url, init) => {
      if ((init.method ?? 'GET') !== 'GET') return undefined;
      if (url.pathname === '/rest/v1/categories') return json([{ id: 'jewellery', name: 'Fine Jewellery', parent_id: null }, { id: 'rings', name: 'Rings', parent_id: 'jewellery' }]);
      if (url.pathname === '/rest/v1/collections') return json([{ id: 'bridal', name: 'Bridal' }]);
      if (url.pathname === '/rest/v1/products') return json([{ id: 'p1', sku: 'R1', slug: 'gold-ring' }]);
      return undefined;
    });
    const res = await app.request('/api/admin/products/import', {
      method: 'POST',
      headers: { Authorization: await bearer(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ dryRun: false, rows: [
        { sku: 'r1', name: 'Dup', category: 'Rings', price_inr: 100 },
        { sku: 'N1', name: 'Gold Ring', category: 'rings', price_inr: 199, collections: 'Bridal' },
        { sku: 'N1', name: 'Again', category: 'Bangles', price_inr: 'abc', mrp_inr: 50, collections: 'Kundan' },
      ] }),
    }, env);
    const out = await res.json();
    expect(out.created).toBe(0);
    expect(out.ready).toBe(1);
    expect(out.problems.map((p: any) => p.row)).toEqual([2, 4]);
    expect(out.problems[0].problems[0]).toMatch(/already in the shop/);
    expect(out.problems[1].problems.join(' ')).toMatch(/also on row 3.*Bangles.*Price.*Kundan/);
    expect(calls.some(c => c.init.method === 'POST' && c.url.pathname === '/rest/v1/products')).toBe(false);
  });

  it('refuses a marketplace order ID entered before', async () => {
    database(admin, url =>
      url.pathname === '/rest/v1/orders' ? json({ order_number: 'AK1042' }) : undefined);
    const res = await app.request('/api/admin/marketplace-orders', {
      method: 'POST',
      headers: { Authorization: await bearer(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'amazon', externalOrderId: '402-1', customerName: 'A', amountINR: 499, items: [{ sku: 'R1', quantity: 1 }] }),
    }, env);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/already entered as AK1042/);
  });
});
