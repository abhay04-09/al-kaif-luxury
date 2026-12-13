import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Env } from '../env';
import { getDb, rowToOrder } from '../lib/db';
import { requireAdmin, requireAuth, optionalAuth, currentUser } from '../lib/auth';
import { captureRazorpayPayment, fetchRazorpayPayment, verifyRazorpaySignature } from '../lib/razorpay';
import { quoteShipping } from '../lib/shipping';
import { cancelShipment, getQuotes, isShipmozoConfigured, pushOrder, schedulePickup, trackByAwb } from '../lib/shipmozo';
import { withinRate, TOO_MANY, CartError } from '../lib/http';
import type { AppEnv } from '../lib/http';
import { priceItems, pincodeOf } from '../lib/pricing';
import { ORDER_STATUSES, normaliseStatus, progressOf, statusFromCourier } from '../lib/statuses';
import type { IncomingItem } from '../lib/pricing';
import {
  writeOrder,
  addressProblem,
  codProblem,
  fromSnapshot,
  returnOrderStock,
  retakeOrderStock,
} from '../lib/orders';
import type { PricedForOrder } from '../lib/orders';
import { fetchAll } from '../lib/fetch-all';

const app = new Hono<AppEnv>();

app.get('/api/orders', optionalAuth, async c => {
  const user = currentUser(c);
  if (!user) return c.json({ error: 'Please sign in first' }, 401);

  const db = getDb(c.env);
  // Every order, not the first 1,000 Supabase would otherwise stop at.
  const rows = await fetchAll<any>((from, to) => {
    let query = db
      .from('orders')
      .select('*, order_items(*)')
      .order('created_at', { ascending: false })
      .order('id', { ascending: true });
    if (user.role !== 'admin') query = query.eq('user_id', user.sub);
    return query.range(from, to);
  });
  return c.json(rows.map(rowToOrder));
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


/**
 * Placing an order.
 *
 * Signed in, always: an order that belongs to nobody cannot be found again or
 * tracked by the person who placed it.
 */
app.post('/api/orders', requireAuth, async c => {
  const body = await c.req.json();
  const { shippingAddress, customerName, customerPhone, paymentMethod } = body;

  if (!shippingAddress || !customerName || !customerPhone) {
    return c.json({ error: 'Shipping address, name and phone are required' }, 400);
  }
  const badAddress = addressProblem(shippingAddress);
  if (badAddress) return c.json({ error: badAddress }, 400);

  if (paymentMethod === 'COD') return placeCodOrder(c, body);
  if (paymentMethod === 'Razorpay') return confirmCardOrder(c, body);
  return c.json({ error: 'Unsupported payment method' }, 400);
});

type OrderBody = {
  items: IncomingItem[];
  shippingAddress: unknown;
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  giftWrapped?: boolean;
  notes?: string | null;
  couponCode?: string | null;
  payment?: { razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string };
};

function customerOf(c: Context<AppEnv>, body: OrderBody) {
  const user = currentUser(c)!;
  return {
    userId: user.sub,
    customerName: body.customerName,
    customerEmail: body.customerEmail ?? user.email ?? '',
    customerPhone: body.customerPhone,
    shippingAddress: body.shippingAddress,
    giftWrapped: body.giftWrapped,
    notes: body.notes,
  };
}

/**
 * Cash on delivery.
 *
 * Priced fresh, with delivery and the cash fee quoted fresh. Anything the
 * browser sends about a card payment is ignored: a COD order used to be able
 * to borrow the delivery charge from a parked card checkout and skip the COD
 * fee.
 */
async function placeCodOrder(c: Context<AppEnv>, body: OrderBody) {
  const user = currentUser(c)!;
  if (!(await withinRate(c, `cod:${user.sub}`, 5, 60 * 60))) {
    return c.json({ error: 'Too many cash-on-delivery orders. Please pay online, or try again later.' }, 429);
  }
  const problem = await codProblem(c.env, user.sub);
  if (problem) throw new CartError(problem);

  const priced = await priceItems(c.env, body.items, { couponCode: body.couponCode, userId: user.sub });
  const quote = await quoteShipping(c.env, {
    pincode: pincodeOf(body.shippingAddress),
    cod: true,
    goodsINR: priced.totalINR,
    pieces: priced.lines.reduce((n, l) => n + l.quantity, 0),
  });

  const written = await writeOrder(c.env, {
    ...customerOf(c, body),
    priced,
    shippingINR: quote.shippingINR,
    codFeeINR: quote.codFeeINR,
    paymentMethod: 'COD',
    paymentStatus: 'Pending',
    razorpayOrderId: null,
    razorpayPaymentId: null,
  });
  if (written === 'duplicate') throw new Error('A cash order cannot be a duplicate payment');
  return c.json(written, 201);
}

/**
 * A card, UPI or net-banking payment that Razorpay has taken.
 *
 * The order is written from the basket parked when the payment window opened
 * — the prices and delivery the client was actually charged — not from a fresh
 * price. A price edit or a sold-out piece in the minutes between used to leave
 * the client charged with no order.
 */
async function confirmCardOrder(c: Context<AppEnv>, body: OrderBody) {
  const user = currentUser(c)!;
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body.payment ?? {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return c.json({ error: 'Missing Razorpay payment details' }, 400);
  }
  const valid = await verifyRazorpaySignature(c.env, razorpay_order_id, razorpay_payment_id, razorpay_signature);
  if (!valid) return c.json({ error: 'Payment verification failed' }, 400);

  const db = getDb(c.env);

  // The webhook usually gets here first. The signature cannot be forged, so the
  // order it wrote is this payer's: hand it back.
  const settledOrder = async () => {
    const { data } = await db
      .from('orders')
      .select('*, order_items(*)')
      .eq('razorpay_payment_id', razorpay_payment_id)
      .maybeSingle();
    return data;
  };
  const settled = await settledOrder();
  if (settled) {
    if (settled.user_id && settled.user_id !== user.sub) {
      return c.json({ error: 'This payment has already been used' }, 409);
    }
    return c.json(rowToOrder(settled), 200);
  }

  const { data: parked } = await db
    .from('pending_checkouts')
    .select('*')
    .eq('razorpay_order_id', razorpay_order_id)
    .maybeSingle();
  if (parked?.user_id && parked.user_id !== user.sub) {
    console.error(`Payment ${razorpay_payment_id}: parked checkout belongs to another account`);
    return c.json({ error: 'Payment does not match this order' }, 400);
  }

  let priced: PricedForOrder;
  let shippingINR: number;
  let codFeeINR = 0;
  const snapshot = parked ? fromSnapshot(parked.priced) : null;

  if (snapshot && parked?.total_inr !== null && parked?.total_inr !== undefined) {
    priced = snapshot;
    shippingINR = Math.round(Number(parked.shipping_inr) || 0);
    codFeeINR = Math.round(Number(parked.cod_fee_inr) || 0);
  } else {
    // A checkout parked before migration 024, or one that could not be parked:
    // price it again, as before.
    priced = await priceItems(c.env, parked?.items ?? body.items, { couponCode: body.couponCode, userId: user.sub });
    if (parked) {
      shippingINR = Math.round(Number(parked.shipping_inr) || 0);
      codFeeINR = Math.round(Number(parked.cod_fee_inr) || 0);
    } else {
      const quote = await quoteShipping(c.env, {
        pincode: pincodeOf(body.shippingAddress),
        cod: false,
        goodsINR: priced.totalINR,
        pieces: priced.lines.reduce((n, l) => n + l.quantity, 0),
      });
      shippingINR = quote.shippingINR;
      codFeeINR = quote.codFeeINR;
    }
  }

  const expectedPaise = Math.round((priced.totalINR + shippingINR + codFeeINR) * 100);
  const payment = await fetchRazorpayPayment(c.env, razorpay_payment_id);
  const mismatch = !payment
    ? 'no such payment at Razorpay'
    : payment.order_id !== razorpay_order_id
      ? `payment belongs to order ${payment.order_id}`
      : payment.currency !== 'INR'
        ? `currency ${payment.currency}`
        : payment.status !== 'captured' && payment.status !== 'authorized'
          ? `status ${payment.status}`
          : payment.amount !== expectedPaise
            ? `paid ${payment.amount} paise, basket is ${expectedPaise}`
            : null;
  if (mismatch) {
    // Log loudly: a real customer may have been charged.
    console.error(`Rejected Razorpay payment ${razorpay_payment_id} (order ${razorpay_order_id}): ${mismatch}`);
    return c.json({ error: 'Payment does not match this order' }, 400);
  }

  if (payment!.status === 'authorized') {
    const captured = await captureRazorpayPayment(c.env, razorpay_payment_id, payment!.amount);
    if (captured?.status !== 'captured') {
      return c.json(
        {
          error:
            'Your bank has not released the payment yet. If money has left your account and no order appears within an hour, write to us and we will sort it out.',
        },
        502
      );
    }
  }

  const written = await writeOrder(c.env, {
    ...customerOf(c, body),
    priced,
    shippingINR,
    codFeeINR,
    paymentMethod: 'Razorpay',
    paymentStatus: 'Paid',
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
  });

  if (written === 'duplicate') {
    const again = await settledOrder();
    if (again) return c.json(rowToOrder(again), 200);
    return c.json({ error: 'This payment has already been used' }, 409);
  }

  await db.from('pending_checkouts').delete().eq('razorpay_order_id', razorpay_order_id);
  return c.json(written, 201);
}

// ---------------------------------------------------------------- shipping

/** Hands an order to the courier and records what comes back. */
app.post('/api/orders/:id/ship', requireAdmin, async c => {
  if (!isShipmozoConfigured(c.env)) {
    return c.json({ error: 'Shipmozo is not configured yet' }, 503);
  }

  const db = getDb(c.env);
  const orderId = c.req.param('id')!;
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
      order_status: result.awbNumber ? 'Pickup Pending' : row.order_status,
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
      order_status: 'Pickup Pending',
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
      const now = normaliseStatus(current?.order_status);
      // A return is news whenever it comes; otherwise only ever forward, and
      // never out of Cancelled or RTO.
      const forward = implied === 'RTO'
        ? now !== 'Cancelled' && now !== 'RTO' && now !== 'Delivered'
        : now !== 'Cancelled' && now !== 'RTO' && progressOf(now) < progressOf(implied);
      if (forward) {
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
 * Called when the panel moves an order into Cancelled. Safe to reach twice: the
 * stock goes back only if the order's stock_returned flag says it has not yet.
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
  reason?: string,
  options: { restock?: boolean } = {}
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

  // The pieces go back on the shelf — once, however often this is reached.
  try {
    if (options.restock !== false) await returnOrderStock(env, row.id, row.order_items ?? []);
  } catch (err: any) {
    console.error(`Could not restock order ${row.order_number}: ${err?.message}`);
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

// Clients cannot cancel an order themselves: under the December 2026 policy an
// order cannot be cancelled once confirmed. The shop still can, from the panel,
// through PUT /api/orders/:id/status.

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
  const body = await c.req.json();
  const allowed = ORDER_STATUSES as readonly string[];
  if (!allowed.includes(body?.status)) return c.json({ error: 'Invalid status' }, 400);
  const status: string = body.status;

  const db = getDb(c.env);
  const orderId = c.req.param('id')!;

  const { data: before } = await db
    .from('orders')
    .select('order_status, rto_received_at')
    .eq('id', orderId)
    .maybeSingle();
  const was = before ? normaliseStatus(before.order_status) : null;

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
  if (status === 'Cancelled' && was !== 'Cancelled') {
    // A parcel on its way back is not on the shelf yet: its stock returns when
    // the shop marks it received, not when it is cancelled.
    await settleCancellation(c.env, db, data, 'admin', undefined, {
      restock: was !== 'RTO' || Boolean(before?.rto_received_at),
    });
    const { data: fresh } = await db
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderId)
      .maybeSingle();
    if (fresh) return c.json(rowToOrder(fresh));
  }

  // Bringing a cancelled order back takes its pieces off the shelf again. Before,
  // the stock stayed where the cancellation had put it, and cancelling a second
  // time added the same pieces back twice.
  if (was === 'Cancelled' && status !== 'Cancelled') {
    await retakeOrderStock(c.env, orderId);
    await db
      .from('orders')
      .update({ cancelled_at: null, cancelled_by: null, cancellation_reason: null })
      .eq('id', orderId);
    const { data: fresh } = await db
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderId)
      .maybeSingle();
    if (fresh) return c.json(rowToOrder(fresh));
  }

  return c.json(rowToOrder(data));
});


/**
 * The returned parcel has reached the shop: its pieces go back on the shelf.
 * Only for an order in RTO, and only once (return_order_stock keeps count).
 */
app.put('/api/orders/:id/rto-received', requireAdmin, async c => {
  const db = getDb(c.env);
  const orderId = c.req.param('id')!;
  const { data: row } = await db.from('orders').select('*, order_items(*)').eq('id', orderId).maybeSingle();
  if (!row) return c.json({ error: 'Order not found' }, 404);
  if (normaliseStatus(row.order_status) !== 'RTO') {
    return c.json({ error: 'Only an order in RTO can be marked as received back' }, 400);
  }
  if (!row.rto_received_at) {
    await returnOrderStock(c.env, orderId, row.order_items ?? []);
    await db.from('orders').update({ rto_received_at: new Date().toISOString() }).eq('id', orderId);
  }
  const { data: fresh } = await db.from('orders').select('*, order_items(*)').eq('id', orderId).single();
  return c.json(rowToOrder(fresh));
});

export default app;
