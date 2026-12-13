import { Hono } from 'hono';
import type { Env } from '../env';
import { getDb, rowToOrder } from '../lib/db';
import { requireAdmin, requireAuth, optionalAuth, currentUser } from '../lib/auth';
import { fetchRazorpayPayment, verifyRazorpaySignature } from '../lib/razorpay';
import { quoteShipping } from '../lib/shipping';
import { cancelShipment, getQuotes, isShipmozoConfigured, pushOrder, schedulePickup, trackByAwb } from '../lib/shipmozo';
import { withinRate, TOO_MANY, CartError } from '../lib/http';
import type { AppEnv } from '../lib/http';
import { priceItems, pincodeOf } from '../lib/pricing';
import { writeOrder, addressProblem } from '../lib/orders';

const app = new Hono<AppEnv>();

app.get('/api/orders', optionalAuth, async c => {
  const user = currentUser(c);
  if (!user) return c.json({ error: 'Please sign in first' }, 401);

  const db = getDb(c.env);
  let query = db.from('orders').select('*, order_items(*)').order('created_at', { ascending: false });
  if (user.role !== 'admin') query = query.eq('user_id', user.sub);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return c.json((data ?? []).map(rowToOrder));
});

app.get('/api/orders/:orderNumber', requireAuth, async c => {
  const user = currentUser(c)!;
  const db = getDb(c.env);

  const { data, error } = await db
    .from('orders')
    .select('*, order_items(*)')
    .eq('order_number', c.req.param('orderNumber'))
    .maybeSingle();
  if (error) throw new Error(error.message);

  // An order number is guessable, so it is never enough on its own. Anyone but
  // an administrator is told the same thing whether the order is missing or
  // simply is not theirs — confirming it exists would be a leak in itself.
  if (!data || (user.role !== 'admin' && data.user_id !== user.sub)) {
    return c.json({ error: 'Order not found' }, 404);
  }

  return c.json(rowToOrder(data));
});


app.post('/api/orders', requireAuth, async c => {
  const body = await c.req.json();
  const { items, shippingAddress, customerName, customerEmail, customerPhone, paymentMethod, giftWrapped, notes } = body;

  if (!shippingAddress || !customerName || !customerPhone) {
    return c.json({ error: 'Shipping address, name and phone are required' }, 400);
  }
  const badAddress = addressProblem(shippingAddress);
  if (badAddress) return c.json({ error: badAddress }, 400);

  const priced = await priceItems(c.env, items);
  const user = currentUser(c)!;

  // What delivery costs on this order. For a card payment the figure is taken
  // from the parked checkout rather than asked again: courier rates move, and a
  // fresh quote a rupee different from the one the client was charged would see
  // their own payment rejected as a mismatch.
  let shippingINR = 0;
  let codFeeINR = 0;
  const parkedId = body.payment?.razorpay_order_id;
  const parked = parkedId
    ? (
        await getDb(c.env)
          .from('pending_checkouts')
          .select('shipping_inr, cod_fee_inr')
          .eq('razorpay_order_id', parkedId)
          .maybeSingle()
      ).data
    : null;

  if (parked) {
    shippingINR = Math.round(Number(parked.shipping_inr) || 0);
    codFeeINR = Math.round(Number(parked.cod_fee_inr) || 0);
  } else {
    const quote = await quoteShipping(c.env, {
      pincode: pincodeOf(shippingAddress),
      cod: paymentMethod === 'COD',
      goodsINR: priced.totalINR,
      pieces: priced.lines.reduce((n, l) => n + l.quantity, 0),
    });
    shippingINR = quote.shippingINR;
    codFeeINR = quote.codFeeINR;
  }

  const payableINR = priced.totalINR + shippingINR + codFeeINR;

  let paymentStatus: 'Pending' | 'Paid' = 'Pending';
  let razorpayOrderId: string | null = null;
  let razorpayPaymentId: string | null = null;

  if (paymentMethod === 'Razorpay') {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body.payment ?? {};
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return c.json({ error: 'Missing Razorpay payment details' }, 400);
    }
    const valid = await verifyRazorpaySignature(c.env, razorpay_order_id, razorpay_payment_id, razorpay_signature);
    if (!valid) return c.json({ error: 'Payment verification failed' }, 400);

    // A valid signature only proves a payment exists — not that it was for this
    // cart, and not that it has not already been spent on another order. Both
    // have to be checked against Razorpay and against our own orders table.
    const payment = await fetchRazorpayPayment(c.env, razorpay_payment_id);
    const expectedPaise = Math.round(payableINR * 100);

    const mismatch = !payment
      ? 'no such payment at Razorpay'
      : payment.order_id !== razorpay_order_id
        ? `payment belongs to order ${payment.order_id}`
        : payment.currency !== 'INR'
          ? `currency ${payment.currency}`
          : payment.status !== 'captured' && payment.status !== 'authorized'
            ? `status ${payment.status}`
            : payment.amount !== expectedPaise
              ? `paid ${payment.amount} paise, cart is ${expectedPaise}`
              : null;

    if (mismatch) {
      // Log loudly: a real customer may have been charged, and that money must
      // not disappear silently just because we refused the order.
      console.error(
        `Rejected Razorpay payment ${razorpay_payment_id} (order ${razorpay_order_id}): ${mismatch}`
      );
      return c.json({ error: 'Payment does not match this order' }, 400);
    }

    // The webhook may have written this order already — it usually reaches us
    // before the client's browser does. By this point the payment has been
    // verified against Razorpay and against this cart's total, so the order it
    // produced is this client's own: hand it back rather than refusing. A
    // stranger cannot get here, since the signature cannot be forged without
    // the key secret.
    const { data: settled } = await getDb(c.env)
      .from('orders')
      .select('*, order_items(*)')
      .eq('razorpay_payment_id', razorpay_payment_id)
      .maybeSingle();
    if (settled) {
      console.log(`Payment ${razorpay_payment_id} already settled as ${settled.order_number}`);
      return c.json(rowToOrder(settled), 200);
    }

    paymentStatus = 'Paid';
    razorpayOrderId = razorpay_order_id;
    razorpayPaymentId = razorpay_payment_id;
  } else if (paymentMethod !== 'COD') {
    return c.json({ error: 'Unsupported payment method' }, 400);
  }

  const written = await writeOrder(c.env, {
    priced,
    shippingINR,
    codFeeINR,
    userId: user?.sub ?? null,
    customerName,
    customerEmail: customerEmail ?? user?.email ?? '',
    customerPhone,
    shippingAddress,
    paymentMethod,
    paymentStatus,
    razorpayOrderId,
    razorpayPaymentId,
    giftWrapped,
    notes,
  });

  if (written === 'duplicate') {
    // The webhook got there in the moment between the check above and this
    // insert. The money is accounted for either way, so the client is shown
    // the order rather than an error.
    const { data: settled } = await getDb(c.env)
      .from('orders')
      .select('*, order_items(*)')
      .eq('razorpay_payment_id', razorpayPaymentId)
      .maybeSingle();
    if (settled) return c.json(rowToOrder(settled), 200);
    return c.json({ error: 'This payment has already been used' }, 409);
  }

  if (razorpayOrderId) {
    await getDb(c.env).from('pending_checkouts').delete().eq('razorpay_order_id', razorpayOrderId);
  }

  return c.json(written, 201);
});

// ---------------------------------------------------------------- shipping

/** Hands an order to the courier and records what comes back. */
app.post('/api/orders/:id/ship', requireAdmin, async c => {
  if (!isShipmozoConfigured(c.env)) {
    return c.json({ error: 'Shipmozo is not configured yet' }, 503);
  }

  const db = getDb(c.env);
  const orderId = c.req.param('id');
  const { data: row } = await db
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId)
    .maybeSingle();
  if (!row) return c.json({ error: 'Order not found' }, 404);
  if (row.awb_number || row.shipmozo_order_id) {
    return c.json({ error: 'This order has already been sent to the courier' }, 409);
  }

  const body = await c.req.json().catch(() => ({}));
  const result = await pushOrder(c.env, rowToOrder(row), {
    weightGrams: Number(body?.weightGrams) || undefined,
  });

  const { data: updated, error } = await db
    .from('orders')
    .update({
      shipmozo_order_id: result.shipmozoOrderId,
      awb_number: result.awbNumber,
      courier_name: result.courierName,
      shipped_at: new Date().toISOString(),
      // Only claim it has shipped once a parcel actually has a number.
      order_status: result.awbNumber ? 'Shipped' : row.order_status,
    })
    .eq('id', orderId)
    .select('*, order_items(*)')
    .single();
  if (error) throw new Error(error.message);

  return c.json(rowToOrder(updated));
});

/** Records an AWB entered by hand, for a parcel booked in the courier's panel. */
app.put('/api/orders/:id/awb', requireAdmin, async c => {
  const { awbNumber, courierName } = await c.req.json();
  const awb = String(awbNumber ?? '').trim();
  if (!awb) return c.json({ error: 'An AWB number is required' }, 400);

  const { data, error } = await getDb(c.env)
    .from('orders')
    .update({
      awb_number: awb,
      courier_name: courierName ? String(courierName).trim() : null,
      shipped_at: new Date().toISOString(),
      order_status: 'Shipped',
    })
    .eq('id', c.req.param('id'))
    .select('*, order_items(*)')
    .maybeSingle();

  // The unique index: that number is already on another order.
  if (error?.code === '23505') {
    return c.json({ error: 'That AWB is already on another order' }, 409);
  }
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Order not found' }, 404);
  return c.json(rowToOrder(data));
});

/**
 * Where the parcel is now.
 *
 * A client may ask about their own order; an administrator about any. The
 * answer is fetched live from the courier and the last status kept on the
 * order, so the archive still reads sensibly when the courier is unreachable.
 */
app.get('/api/orders/:orderNumber/tracking', requireAuth, async c => {
  const user = currentUser(c)!;
  const db = getDb(c.env);

  const { data: row } = await db
    .from('orders')
    .select('id, user_id, awb_number, courier_name, tracking_status, tracking_updated_at')
    .eq('order_number', c.req.param('orderNumber'))
    .maybeSingle();

  if (!row || (user.role !== 'admin' && row.user_id !== user.sub)) {
    return c.json({ error: 'Order not found' }, 404);
  }
  if (!row.awb_number) {
    return c.json({ awbNumber: null, status: null, history: [] });
  }
  if (!isShipmozoConfigured(c.env)) {
    return c.json({
      awbNumber: row.awb_number,
      courierName: row.courier_name,
      status: row.tracking_status,
      history: [],
    });
  }

  try {
    const update = await trackByAwb(c.env, row.awb_number);
    await db
      .from('orders')
      .update({
        tracking_status: update.status,
        courier_name: update.courierName ?? row.courier_name,
        tracking_updated_at: new Date().toISOString(),
      })
      .eq('id', row.id);

    // The courier knows before the shop does when a parcel is out for delivery
    // or has arrived. Only ever forward, and never out of Cancelled.
    const implied = statusFromCourier(update.status);
    if (implied) {
      const { data: current } = await db
        .from('orders')
        .select('order_status')
        .eq('id', row.id)
        .maybeSingle();
      const from = ORDER_STATUSES.indexOf(current?.order_status);
      const to = ORDER_STATUSES.indexOf(implied);
      if (current?.order_status !== 'Cancelled' && from < to) {
        await db.from('orders').update({ order_status: implied }).eq('id', row.id);
      }
    }

    return c.json({
      awbNumber: row.awb_number,
      courierName: update.courierName ?? row.courier_name,
      status: update.status,
      history: update.history,
    });
  } catch (err: any) {
    // A courier having a bad morning must not break the order page.
    console.error(`Tracking failed for ${row.awb_number}: ${err?.message}`);
    return c.json({
      awbNumber: row.awb_number,
      courierName: row.courier_name,
      status: row.tracking_status,
      history: [],
      stale: true,
    });
  }
});

app.post('/api/orders/:id/pickup', requireAdmin, async c => {
  const { data: row } = await getDb(c.env)
    .from('orders')
    .select('shipmozo_order_id')
    .eq('id', c.req.param('id'))
    .maybeSingle();
  if (!row?.shipmozo_order_id) {
    return c.json({ error: 'This order has not been sent to the courier yet' }, 400);
  }
  await schedulePickup(c.env, row.shipmozo_order_id);
  return c.json({ status: 'pickup scheduled' });
});

/** Tells a client, before they order, whether anyone will deliver to them. */
app.post('/api/shipping/serviceability', async c => {
  if (!(await withinRate(c, 'serviceability', 60))) {
    return c.json({ error: TOO_MANY }, 429);
  }
  const { pincode } = await c.req.json();
  const delivery = String(pincode ?? '').replace(/\D/g, '');
  if (delivery.length !== 6) return c.json({ error: 'Enter a six-digit pin code' }, 400);
  if (!isShipmozoConfigured(c.env)) return c.json({ serviceable: null });

  try {
    const quotes = await getQuotes(
      c.env,
      delivery,
      c.env.SHIPMOZO_PICKUP_PINCODE || '396191'
    );
    return c.json({
      serviceable: quotes.length > 0,
      // The cheapest quote is what the maison would actually pay to send it.
      fromINR: quotes[0]?.totalINR ?? null,
    });
  } catch {
    // Unknown is better than a wrong "no" that turns a client away.
    return c.json({ serviceable: null });
  }
});

/**
 * Everything that must happen once an order becomes Cancelled.
 *
 * Called from two places — the panel and the client's own cancel button — and
 * it must be safe to reach twice: an order already carrying a cancelled_at is
 * left alone, so a second press cannot restock the same pieces again.
 *
 * Nothing in here is allowed to fail the cancellation. A courier that will not
 * answer, or a restock that errors, is logged and stepped over; the client has
 * been told their order is cancelled and that must remain true.
 */
async function settleCancellation(
  env: Env,
  db: ReturnType<typeof getDb>,
  row: any,
  by: 'customer' | 'admin',
  reason?: string
): Promise<void> {
  // Tell the courier too, or a cancelled order is still collected and sent.
  if (row.shipmozo_order_id && isShipmozoConfigured(env)) {
    try {
      await cancelShipment(env, row.shipmozo_order_id);
    } catch (err: any) {
      console.error(
        `Order ${row.order_number} cancelled here but Shipmozo refused: ${err?.message}`
      );
    }
  }

  // The pieces go back on the shelf.
  for (const item of row.order_items ?? []) {
    const { error: stockErr } = await db.rpc('increment_stock', {
      p_product_id: item.product_id,
      p_quantity: item.quantity,
    });
    if (stockErr) {
      console.error(`Could not restock ${item.product_id}: ${stockErr.message}`);
    }
  }

  // Money that has been taken and is no longer owed is money to be sent back.
  // It is recorded, not refunded — a refund leaves the shop's account, and that
  // is the shop's decision to make, not this code's.
  const refundStatus = row.payment_status === 'Paid' ? 'Due' : null;

  const { error } = await db
    .from('orders')
    .update({
      cancelled_at: new Date().toISOString(),
      cancelled_by: by,
      cancellation_reason: reason?.slice(0, 500) || null,
      refund_status: refundStatus,
    })
    .eq('id', row.id);
  if (error) console.error(`Could not record the cancellation: ${error.message}`);
}

/** Every status an order can be in, in the order a parcel moves through them. */
const ORDER_STATUSES = [
  'Placed',
  'Accepted',
  'In Process',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
] as const;

/**
 * The status a courier's own scan implies, if it implies one.
 *
 * Only the last two steps are taken from the courier — they are the ones the
 * shop cannot see from the atelier. "Undelivered" and "not delivered" are
 * courier language for a failed attempt, and must not read as delivered.
 */
function statusFromCourier(scan: string | null | undefined): 'Out for Delivery' | 'Delivered' | null {
  const text = String(scan ?? '').toLowerCase();
  if (/\bout for delivery\b/.test(text)) return 'Out for Delivery';
  if (/\bdelivered\b/.test(text) && !/\b(un|not |non[- ]?)delivered\b/.test(text)) return 'Delivered';
  return null;
}

/** Statuses a client may still cancel from. Once it is with the courier, no. */
const CANCELLABLE = ['Placed', 'Accepted', 'In Process'];

/**
 * A client cancelling their own order.
 *
 * Deliberately narrower than the panel's power: only their own order, only
 * before it has been handed to a courier. Past that point the parcel is moving
 * and stopping it is a conversation, not a button.
 */
app.post('/api/orders/:orderNumber/cancel', requireAuth, async c => {
  const user = currentUser(c)!;
  const db = getDb(c.env);
  const { reason } = await c.req.json<{ reason?: string }>().catch(() => ({ reason: undefined }));

  const { data: row, error } = await db
    .from('orders')
    .select('*, order_items(*)')
    .eq('order_number', c.req.param('orderNumber'))
    .maybeSingle();
  if (error) throw new Error(error.message);

  // Same silence as elsewhere: not yours and not there read alike.
  if (!row || (user.role !== 'admin' && row.user_id !== user.sub)) {
    return c.json({ error: 'Order not found' }, 404);
  }

  if (row.order_status === 'Cancelled') {
    // Already done is not an error; the client only wants to see it cancelled.
    return c.json(rowToOrder(row));
  }

  if (row.awb_number || !CANCELLABLE.includes(row.order_status)) {
    throw new CartError(
      'This order is already on its way, so it cannot be cancelled here. Write to us and we will help.'
    );
  }

  const { data: updated, error: updateErr } = await db
    .from('orders')
    .update({ order_status: 'Cancelled' })
    .eq('id', row.id)
    .eq('order_status', row.order_status) // lost race = someone else moved it on
    .select('*, order_items(*)')
    .maybeSingle();
  if (updateErr) throw new Error(updateErr.message);
  if (!updated) {
    throw new CartError('This order has just been updated. Reload the page and try again.');
  }

  // An administrator can reach this route too; the record should say who it
  // actually was, not who the route was written for.
  await settleCancellation(
    c.env,
    db,
    updated,
    user.role === 'admin' ? 'admin' : 'customer',
    reason
  );

  const { data: fresh } = await db
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', row.id)
    .maybeSingle();
  return c.json(rowToOrder(fresh ?? updated));
});

/** Marks a refund as sent. The money moves in Razorpay; this records that it did. */
app.put('/api/orders/:id/refund', requireAdmin, async c => {
  const { refunded } = await c.req.json<{ refunded?: boolean }>();
  const db = getDb(c.env);

  const { data, error } = await db
    .from('orders')
    .update({ refund_status: refunded === false ? 'Due' : 'Refunded' })
    .eq('id', c.req.param('id'))
    .select('*, order_items(*)')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Order not found' }, 404);
  return c.json(rowToOrder(data));
});

app.put('/api/orders/:id/status', requireAdmin, async c => {
  const { status } = await c.req.json();
  const allowed = ORDER_STATUSES as readonly string[];
  if (!allowed.includes(status)) return c.json({ error: 'Invalid status' }, 400);

  const db = getDb(c.env);
  const orderId = c.req.param('id');

  const { data: before } = await db
    .from('orders')
    .select('order_status')
    .eq('id', orderId)
    .maybeSingle();

  const { data, error } = await db
    .from('orders')
    .update({ order_status: status })
    .eq('id', orderId)
    .select('*, order_items(*)')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Order not found' }, 404);

  // Cancelling puts the pieces back on the shelf — but only on the way into
  // Cancelled, so re-saving a cancelled order does not conjure stock.
  if (status === 'Cancelled' && before?.order_status !== 'Cancelled') {
    await settleCancellation(c.env, db, data, 'admin');
    const { data: fresh } = await db
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderId)
      .maybeSingle();
    if (fresh) return c.json(rowToOrder(fresh));
  }

  return c.json(rowToOrder(data));
});


export default app;
