import type { Env } from '../env';
import { getDb, rowToOrder } from './db';
import { sendOrderEmails } from './email';
import { priceItems } from './pricing';

export type PricedCart = Awaited<ReturnType<typeof priceItems>>;
export type PricedLine = PricedCart['lines'][number];

export interface OrderDraft {
  priced: PricedCart;
  /** What the client was quoted, not what the courier would say now. */
  shippingINR?: number;
  codFeeINR?: number;
  userId: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: unknown;
  paymentMethod: string;
  paymentStatus: 'Pending' | 'Paid';
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  giftWrapped?: boolean;
  notes?: string | null;
}

/**
 * Writes an order and its lines.
 *
 * Shared by the browser's confirmation and by Razorpay's webhook, which race
 * each other whenever a payment succeeds. The unique index on
 * razorpay_payment_id decides which one wins; the loser is told 'duplicate'
 * rather than raising, because a second attempt at the same payment is the
 * system working, not a fault.
 */
/**
 * The next order number, counted out by the database.
 *
 * It used to be a random four-digit number on a unique column, which by about
 * a hundred and twenty orders was a coin flip to collide — and a collision was
 * read as a duplicate payment, so a paying client would have seen an error and
 * had no order recorded. A counter cannot collide.
 *
 * If the sequence cannot be reached the order still has to be written, so it
 * falls back to a timestamp-based number: ugly, but unique, and an ugly number
 * is better than a lost sale.
 */
export async function nextOrderNumber(db: ReturnType<typeof getDb>): Promise<string> {
  const { data, error } = await db.rpc('next_order_number');
  if (error || !data) {
    console.error(`Order number sequence unavailable: ${error?.message}`);
    return `AK${Date.now().toString().slice(-8)}`;
  }
  return String(data);
}

/** True only for the unique index on razorpay_payment_id — the one that means
 *  "this payment is already an order", as opposed to any other clash. */
export function isDuplicatePayment(err: any): boolean {
  if (err?.code !== '23505') return false;
  const text = `${err.message ?? ''} ${err.details ?? ''} ${err.hint ?? ''}`;
  return /razorpay_payment_id/.test(text);
}

export async function writeOrder(env: Env, draft: OrderDraft) {
  const db = getDb(env);
  const id = `ord-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const orderNumber = await nextOrderNumber(db);
  const shippingINR = Math.max(0, Math.round(Number(draft.shippingINR) || 0));
  const codFeeINR = Math.max(0, Math.round(Number(draft.codFeeINR) || 0));

  const { data: orderRow, error: orderErr } = await db
    .from('orders')
    .insert({
      id,
      order_number: orderNumber,
      user_id: draft.userId,
      customer_name: draft.customerName,
      customer_email: draft.customerEmail,
      customer_phone: draft.customerPhone,
      shipping_address: draft.shippingAddress,
      subtotal_inr: draft.priced.subtotalINR,
      tax_inr: draft.priced.taxINR,
      discount_inr: 0,
      shipping_inr: shippingINR,
      cod_fee_inr: codFeeINR,
      // What was actually charged: the goods, the delivery, and the cash fee.
      total_inr: draft.priced.totalINR + shippingINR + codFeeINR,
      total_usd: draft.priced.totalUSD,
      payment_method: draft.paymentMethod,
      payment_status: draft.paymentStatus,
      order_status: 'Placed',
      razorpay_order_id: draft.razorpayOrderId,
      razorpay_payment_id: draft.razorpayPaymentId,
      gift_wrapped: !!draft.giftWrapped,
      notes: draft.notes ?? null,
    })
    .select('*')
    .single();

  // Only a repeat of the same payment is a duplicate. Any other unique clash is
  // a fault of ours and must be raised, not quietly reported to a paying client
  // as "this payment has already been used".
  if (isDuplicatePayment(orderErr)) return 'duplicate' as const;
  if (orderErr || !orderRow) throw new Error(orderErr?.message ?? 'Order insert failed');

  const { error: itemsErr } = await db.from('order_items').insert(
    draft.priced.lines.map(l => ({
      order_id: id,
      product_id: l.product.id,
      product_name: l.product.name,
      quantity: l.quantity,
      price_inr: l.product.priceINR,
      price_usd: l.product.priceUSD,
      image: l.product.image,
      selected_metal: l.selectedMetal ?? null,
      selected_size: l.selectedSize ?? null,
    }))
  );
  if (itemsErr) throw new Error(itemsErr.message);

  // Take the pieces off the shelf. The database settles this, not us: two
  // clients paying in the same second would otherwise both read the same count
  // and both write one less, selling the last piece twice.
  for (const line of draft.priced.lines) {
    const { data: taken, error: stockErr } = await db.rpc('decrement_stock', {
      p_product_id: line.product.id,
      p_quantity: line.quantity,
    });
    if (stockErr) {
      console.error(`Stock update failed for ${line.product.id}: ${stockErr.message}`);
    } else if (taken === false) {
      // The piece sold out between paying and recording. Refusing now would
      // strand a client who has already been charged, so the order stands and
      // the maison is told to sort it out.
      console.error(
        `OVERSOLD: order ${orderNumber} took ${line.quantity} x ${line.product.name} (${line.product.id}) with insufficient stock`
      );
    }
  }

  const { data: full } = await db.from('orders').select('*, order_items(*)').eq('id', id).single();
  const order = rowToOrder(full);

  // Both the browser's confirmation and the webhook's recovery come through
  // here, so a client whose browser died is still written to. A mail failure
  // is never allowed to undo an order that has already been paid for.
  try {
    await sendOrderEmails(env, order);
  } catch (err) {
    console.error(`Order emails failed for ${order.orderNumber}:`, err);
  }

  return order;
}

/**
 * Placing an order.
 *
 * Signed in, always. An order that belongs to nobody cannot be found again,
 * tracked, or cancelled by the person who placed it, and it leaves the maison
 * with a parcel and no account to tie it to. The page guards this too; this is
 * the guard that cannot be walked around.
 */
/**
 * Refuses an address a courier could not deliver to.
 *
 * The checkout asks for the house number, the area and the pin code as separate
 * fields, but the page is only a courtesy — the API is what a parcel is actually
 * booked from, so it checks the same things. Older one-line addresses are still
 * accepted, since orders already on file were written that way.
 */
export function addressProblem(address: unknown): string | null {
  if (!address) return 'A delivery address is required';
  if (typeof address !== 'object') return null;
  const a = address as Record<string, unknown>;
  const text = (key: string) => String(a[key] ?? '').trim();

  if (text('addressLine1').length < 2) return 'Please enter your house or flat number and building';
  if ('addressLine2' in a && text('addressLine2').length < 3) {
    return 'Please enter your area, street or locality';
  }
  if (!/^\d{6}$/.test(text('pincode'))) return 'Please enter a six-digit PIN code';
  return null;
}
