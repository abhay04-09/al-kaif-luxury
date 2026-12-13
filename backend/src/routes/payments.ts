import { Hono } from 'hono';
import { getDb } from '../lib/db';
import { requireAuth, currentUser } from '../lib/auth';
import { createRazorpayOrder, verifyWebhookSignature } from '../lib/razorpay';
import type { AppEnv } from '../lib/http';
import { priceItems, priceOrder } from '../lib/pricing';
import { writeOrder, addressProblem, toSnapshot, fromSnapshot } from '../lib/orders';
import type { PricedForOrder } from '../lib/orders';

const app = new Hono<AppEnv>();

// ---------------------------------------------------------------- payments (Razorpay)

app.post('/api/payments/razorpay/order', requireAuth, async c => {
  const body = await c.req.json();
  const { items, shippingAddress, customerName, customerEmail, customerPhone, giftWrapped, notes, couponCode } = body;
  // Checked before Razorpay is asked for anything: a client charged for an
  // order that is then refused over its address is the worst of both.
  const badAddress = addressProblem(shippingAddress);
  if (badAddress) return c.json({ error: badAddress }, 400);
  // Razorpay is asked for the whole amount, delivery included — a payment
  // window showing less than the order costs is a shortfall nobody can fix
  // afterwards.
  const user = currentUser(c);
  const priced = await priceOrder(c.env, items, { address: shippingAddress, cod: false, couponCode, userId: user?.sub ?? null });
  const rzpOrder = await createRazorpayOrder(c.env, priced.grandTotalINR, `rcpt_${Date.now()}`);

  // A checkout that was opened and abandoned leaves its basket parked forever.
  // Razorpay orders expire long before this, so anything older is dead weight.
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  await getDb(c.env).from('pending_checkouts').delete().lt('created_at', cutoff);

  // Park the basket before the payment window opens. If the client pays and
  // their browser never makes it back, the webhook has everything it needs to
  // finish the order without them.
  if (shippingAddress && customerName && customerPhone) {
    const parkedRow = {
      razorpay_order_id: rzpOrder.id,
      user_id: user?.sub ?? null,
      customer_name: customerName,
      customer_email: customerEmail ?? user?.email ?? '',
      customer_phone: customerPhone,
      shipping_address: shippingAddress,
      items,
      gift_wrapped: !!giftWrapped,
      notes: notes ?? null,
      shipping_inr: priced.shippingINR,
      cod_fee_inr: priced.codFeeINR,
      // The basket as priced now, and the amount Razorpay is asked for: the
      // order is written from these, whatever happens to prices meanwhile.
      priced: toSnapshot(priced),
      total_inr: priced.grandTotalINR,
    };
    let { error } = await getDb(c.env).from('pending_checkouts').insert(parkedRow);
    if (error && /priced|total_inr/.test(error.message)) {
      // Migration 024 not run yet: park without the snapshot, as before.
      const { priced: _p, total_inr: _t, ...legacy } = parkedRow;
      ({ error } = await getDb(c.env).from('pending_checkouts').insert(legacy));
    }
    // Never block the payment over this — losing recovery is far better than
    // refusing a client who is ready to pay.
    if (error) console.error(`Could not park checkout ${rzpOrder.id}: ${error.message}`);
  }

  return c.json({
    razorpayOrderId: rzpOrder.id,
    amount: rzpOrder.amount, // paise
    currency: rzpOrder.currency,
    keyId: c.env.RAZORPAY_KEY_ID, // public key id — safe to expose
    totalINR: priced.grandTotalINR,
    shippingINR: priced.shippingINR,
  });
});

/**
 * Razorpay's own account of what happened.
 *
 * This is the safety net for a payment that succeeded while the client's
 * browser did not come back — a closed tab, a flat battery, a train tunnel.
 * Razorpay retries a delivery it cannot get a 2xx for, so anything that a
 * retry cannot fix answers 200 and shouts in the log instead.
 */
app.post('/api/payments/razorpay/webhook', async c => {
  const secret = c.env.RAZORPAY_WEBHOOK_SECRET;
  // Without a secret nothing can be trusted, and accepting unsigned events
  // would let anyone mark orders paid.
  if (!secret) {
    console.error('Razorpay webhook arrived but RAZORPAY_WEBHOOK_SECRET is not set');
    return c.json({ error: 'Webhooks are not configured' }, 503);
  }

  const signature = c.req.header('X-Razorpay-Signature');
  const raw = await c.req.text();
  if (!signature || !(await verifyWebhookSignature(secret, raw, signature))) {
    return c.json({ error: 'Invalid signature' }, 400);
  }

  const event = JSON.parse(raw);
  const payment = event?.payload?.payment?.entity;
  if (event?.event !== 'payment.captured' || !payment?.id) {
    return c.json({ status: 'ignored' });
  }

  const db = getDb(c.env);
  const { data: already } = await db
    .from('orders')
    .select('id')
    .eq('razorpay_payment_id', payment.id)
    .maybeSingle();
  // The usual case: the browser came back and wrote the order itself.
  if (already) return c.json({ status: 'already recorded' });

  const { data: parked } = await db
    .from('pending_checkouts')
    .select('*')
    .eq('razorpay_order_id', payment.order_id)
    .maybeSingle();

  if (!parked) {
    console.error(
      `Captured payment ${payment.id} (order ${payment.order_id}) has no order and no parked checkout — needs manual reconciliation`
    );
    return c.json({ status: 'unmatched' });
  }

  // The basket exactly as it was charged, when it was parked with a snapshot.
  const priced: PricedForOrder = fromSnapshot(parked.priced) ?? (await priceItems(c.env, parked.items));
  // The charges the client was quoted when the payment window opened, not what
  // a courier would say now.
  const shippingINR = Math.round(Number(parked.shipping_inr) || 0);
  const codFeeINR = Math.round(Number(parked.cod_fee_inr) || 0);
  const expectedPaise = Math.round((priced.totalINR + shippingINR + codFeeINR) * 100);
  if (payment.amount !== expectedPaise || payment.currency !== 'INR') {
    console.error(
      `Captured payment ${payment.id} is ${payment.amount} ${payment.currency}, parked basket is ${expectedPaise} INR — not recording`
    );
    return c.json({ status: 'mismatched' });
  }

  const written = await writeOrder(c.env, {
    priced,
    shippingINR,
    codFeeINR,
    userId: parked.user_id,
    customerName: parked.customer_name,
    customerEmail: parked.customer_email,
    customerPhone: parked.customer_phone,
    shippingAddress: parked.shipping_address,
    paymentMethod: 'Razorpay',
    paymentStatus: 'Paid',
    razorpayOrderId: payment.order_id,
    razorpayPaymentId: payment.id,
    giftWrapped: parked.gift_wrapped,
    notes: parked.notes,
  });

  await db.from('pending_checkouts').delete().eq('razorpay_order_id', payment.order_id);

  if (written === 'duplicate') return c.json({ status: 'already recorded' });

  console.log(`Recovered order ${written.orderNumber} from webhook for payment ${payment.id}`);
  return c.json({ status: 'recorded', orderNumber: written.orderNumber });
});


export default app;
