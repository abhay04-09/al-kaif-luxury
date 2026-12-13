/**
 * Orders sold on Amazon, Flipkart and Meesho, entered by the shop.
 *
 * They take stock from the same shelf as the website (one product, one stock
 * count), go through the same statuses, and give it back the same way:
 * cancelling returns it at once, an RTO only when the parcel is marked as
 * received. One marketplace order ID can be entered once.
 */
import { Hono } from 'hono';
import { getDb } from '../lib/db';
import { requireAdmin } from '../lib/auth';
import type { AppEnv } from '../lib/http';
import { CartError } from '../lib/http';
import { writeOrder } from '../lib/orders';
import { totalsOf } from '../lib/pricing';
import { shareOut } from '../lib/coupons';
import { canonicalPhone } from '../lib/phone';

const app = new Hono<AppEnv>();

export const CHANNELS = { amazon: 'Amazon', flipkart: 'Flipkart', meesho: 'Meesho' } as const;
type Channel = keyof typeof CHANNELS;

app.post('/api/admin/marketplace-orders', requireAdmin, async c => {
  const body = await c.req.json<any>().catch(() => ({}));
  const channel = String(body.channel ?? '').toLowerCase() as Channel;
  if (!(channel in CHANNELS)) throw new CartError('Choose Amazon, Flipkart or Meesho');

  const externalOrderId = String(body.externalOrderId ?? '').trim();
  if (!externalOrderId || externalOrderId.length > 80) throw new CartError('Enter the marketplace order ID');

  const customerName = String(body.customerName ?? '').trim().slice(0, 120);
  if (!customerName) throw new CartError("Enter the customer's name");
  const phoneDigits = String(body.customerPhone ?? '').trim();
  const phone = phoneDigits ? canonicalPhone(phoneDigits) : null;
  if (phoneDigits && !phone) throw new CartError('The phone number does not look right');

  const amount = Math.round(Number(String(body.amountINR ?? '').replace(/[₹,\s]/g, '')));
  if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000) throw new CartError('Enter the order amount in rupees');

  let createdAt: string | null = null;
  if (body.orderDate) {
    const when = Date.parse(String(body.orderDate));
    if (!Number.isFinite(when) || when > Date.now() + 86_400_000) throw new CartError('The order date does not look right');
    createdAt = new Date(when).toISOString();
  }

  const items: { sku: string; quantity: number }[] = (Array.isArray(body.items) ? body.items : [])
    .map((i: any) => ({ sku: String(i?.sku ?? '').trim().toUpperCase(), quantity: Math.floor(Number(i?.quantity) || 0) }))
    .filter((i: { sku: string }) => i.sku);
  if (items.length === 0) throw new CartError('Add at least one product (SKU and quantity)');
  if (items.some(i => i.quantity < 1 || i.quantity > 500)) throw new CartError('Each quantity must be between 1 and 500');

  const db = getDb(c.env);
  const { data: dupe } = await db
    .from('orders')
    .select('order_number')
    .eq('channel', channel)
    .eq('external_order_id', externalOrderId)
    .maybeSingle();
  if (dupe) {
    return c.json({ error: `${CHANNELS[channel]} order ${externalOrderId} is already entered as ${dupe.order_number}` }, 409);
  }

  // Every SKU must be a product in the shop.
  const found = new Map<string, any>();
  for (const sku of new Set(items.map(i => i.sku))) {
    const { data } = await db.from('products').select('id, name, sku, image, category, price_inr').ilike('sku', sku).limit(2);
    const match = (data ?? []).find((r: any) => String(r.sku ?? '').trim().toUpperCase() === sku);
    if (!match) throw new CartError(`No product has the SKU ${sku}`);
    found.set(sku, match);
  }

  // The amount is shared out over the lines by their shop price, so the order,
  // its GST and the reports add up to what the marketplace paid.
  const weights = items.map(i => Number(found.get(i.sku).price_inr) * i.quantity);
  const shares = shareOut(amount, weights);
  const lines = items.flatMap((i, n) => {
    const p = found.get(i.sku);
    const each = Math.floor(shares[n] / i.quantity);
    const extra = shares[n] - each * i.quantity;
    const make = (quantity: number, price: number) => ({
      quantity,
      product: { id: p.id, name: p.name, priceINR: price, priceUSD: 0, image: p.image ?? null, category: p.category },
    });
    return [
      ...(i.quantity - extra > 0 ? [make(i.quantity - extra, each)] : []),
      ...(extra > 0 ? [make(extra, each + 1)] : []),
    ];
  });

  const written = await writeOrder(c.env, {
    priced: { ...totalsOf(lines), coupon: null },
    userId: null,
    customerName,
    customerEmail: '',
    customerPhone: phone ? `+${phone}` : '',
    shippingAddress: {},
    paymentMethod: CHANNELS[channel],
    paymentStatus: 'Paid',
    razorpayOrderId: null,
    razorpayPaymentId: null,
    channel,
    externalOrderId,
    createdAt,
    notes: body.notes ? String(body.notes).slice(0, 500) : null,
    sendEmails: false,
  });
  if (written === 'duplicate') {
    return c.json({ error: `${CHANNELS[channel]} order ${externalOrderId} is already entered` }, 409);
  }
  return c.json(written, 201);
});

export default app;
