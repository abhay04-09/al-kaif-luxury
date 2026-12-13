/**
 * Coupon codes: made and switched on and off in the panel, typed at the cart.
 */
import { Hono } from 'hono';
import { getDb } from '../lib/db';
import { optionalAuth, currentUser, requireAdmin } from '../lib/auth';
import type { AppEnv } from '../lib/http';
import { CartError, withinRate, TOO_MANY } from '../lib/http';
import { normaliseCode, rowToCoupon } from '../lib/coupons';
import { priceOrder } from '../lib/pricing';
import type { IncomingItem } from '../lib/pricing';

const app = new Hono<AppEnv>();

/**
 * The bag priced on the server, with the coupon (if one is typed) taken off.
 * The cart and checkout show this; the order is priced again the same way.
 */
app.post('/api/cart/price', optionalAuth, async c => {
  if (!(await withinRate(c, 'cart-price', 120))) return c.json({ error: TOO_MANY }, 429);
  const body = await c.req
    .json<{ items?: IncomingItem[]; couponCode?: string; pincode?: string; paymentMethod?: string }>()
    .catch(() => ({} as any));
  const priced = await priceOrder(c.env, Array.isArray(body.items) ? body.items : [], {
    pincode: body.pincode ?? null,
    cod: body.paymentMethod === 'COD',
    couponCode: body.couponCode ?? null,
    userId: currentUser(c)?.sub ?? null,
  });
  return c.json({
    lines: priced.lines.map(l => ({
      productId: l.product.id,
      name: l.product.name,
      priceINR: l.product.priceINR,
      quantity: l.quantity,
    })),
    goodsINR: priced.totalINR,
    taxINR: priced.taxINR,
    shippingINR: priced.shippingINR,
    codFeeINR: priced.codFeeINR,
    totalINR: priced.grandTotalINR,
    coupon: priced.coupon,
  });
});

// ---------------------------------------------------------------- the panel

function couponRow(body: any, creating: boolean): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  const has = (k: string) => body[k] !== undefined;
  const money = (v: unknown, what: string) => {
    if (v === null || v === '' || v === undefined) return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) throw new CartError(`${what} must be a number above 0`);
    return Math.round(n * 100) / 100;
  };
  const count = (v: unknown, what: string) => {
    if (v === null || v === '' || v === undefined) return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) throw new CartError(`${what} must be a whole number, 1 or more`);
    return n;
  };
  const when = (v: unknown, what: string) => {
    if (v === null || v === '' || v === undefined) return null;
    const t = Date.parse(String(v));
    if (!Number.isFinite(t)) throw new CartError(`${what} is not a valid date`);
    return new Date(t).toISOString();
  };

  if (creating || has('code')) {
    const code = normaliseCode(body.code);
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) throw new CartError('The code must be 3–30 letters, digits, - or _');
    row.code = code;
  }
  if (creating || has('kind')) {
    if (body.kind !== 'percent' && body.kind !== 'flat') throw new CartError('Choose % off or ₹ off');
    row.kind = body.kind;
  }
  if (creating || has('value')) {
    const v = money(body.value, 'The discount');
    if (v === null) throw new CartError('Enter the discount');
    if ((row.kind ?? body.kind) === 'percent' && v > 100) throw new CartError('A % discount cannot be above 100');
    row.value = v;
  }
  if (has('maxDiscountINR')) row.max_discount_inr = money(body.maxDiscountINR, 'The largest discount');
  if (has('minCartINR')) row.min_cart_inr = money(body.minCartINR, 'The minimum bag value') ?? 0;
  if (has('startsAt')) row.starts_at = when(body.startsAt, 'The start date');
  if (has('expiresAt')) row.expires_at = when(body.expiresAt, 'The expiry date');
  if (has('totalLimit')) row.total_limit = count(body.totalLimit, 'The total uses');
  if (has('perCustomerLimit')) row.per_customer_limit = count(body.perCustomerLimit, 'Uses per customer');
  if (has('combineOffers')) row.combine_offers = body.combineOffers === true;
  if (has('combineCombos')) row.combine_combos = body.combineCombos === true;
  if (has('active')) row.active = body.active !== false;
  row.updated_at = new Date().toISOString();
  return row;
}

app.get('/api/admin/coupons', requireAdmin, async c => {
  const { data, error } = await getDb(c.env).from('coupons').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return c.json((data ?? []).map(rowToCoupon));
});

app.post('/api/admin/coupons', requireAdmin, async c => {
  const row = couponRow(await c.req.json().catch(() => ({})), true);
  row.id = `cpn-${Date.now()}`;
  const { data, error } = await getDb(c.env).from('coupons').insert(row).select('*').single();
  if (error?.code === '23505') return c.json({ error: `The code ${row.code} already exists` }, 409);
  if (error) throw new Error(error.message);
  return c.json(rowToCoupon(data), 201);
});

/** Edit a coupon, or switch it on and off with { active }. */
app.put('/api/admin/coupons/:id', requireAdmin, async c => {
  const body = await c.req.json().catch(() => ({}));
  const db = getDb(c.env);
  if (body.value !== undefined && body.kind === undefined) {
    const { data: current } = await db.from('coupons').select('kind').eq('id', c.req.param('id')).maybeSingle();
    body.kind = current?.kind;
  }
  const { data, error } = await db
    .from('coupons')
    .update(couponRow(body, false))
    .eq('id', c.req.param('id'))
    .select('*')
    .maybeSingle();
  if (error?.code === '23505') return c.json({ error: 'That code already exists' }, 409);
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Coupon not found' }, 404);
  return c.json(rowToCoupon(data));
});

/** Only a coupon nobody has used can be deleted; a used one is switched off instead. */
app.delete('/api/admin/coupons/:id', requireAdmin, async c => {
  const db = getDb(c.env);
  const { data: coupon } = await db.from('coupons').select('used_count').eq('id', c.req.param('id')).maybeSingle();
  if (!coupon) return c.json({ error: 'Coupon not found' }, 404);
  if (Number(coupon.used_count) > 0) {
    return c.json({ error: 'This coupon has been used on orders. Switch it off instead of deleting it.' }, 409);
  }
  const { error } = await db.from('coupons').delete().eq('id', c.req.param('id'));
  if (error) throw new Error(error.message);
  return c.json({ id: c.req.param('id') });
});

export default app;
