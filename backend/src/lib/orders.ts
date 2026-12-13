import type { Env } from '../env';
import { getDb, rowToOrder } from './db';
import { sendOrderEmails } from './email';
import { priceItems } from './pricing';
import type { AppliedCoupon } from './pricing';
import { CartError } from './http';
import { NOT_YET_SHIPPED } from './statuses';

export type PricedCart = Awaited<ReturnType<typeof priceItems>>;
export type PricedLine = PricedCart['lines'][number];

/** One line of an order: only what is written to order_items. */
export interface OrderLine {
  product: {
    id: string;
    name: string;
    priceINR: number;
    priceUSD?: number | null;
    image?: string | null;
    category?: string | null;
  };
  quantity: number;
  selectedMetal?: string;
  selectedSize?: string;
}

/** The money and lines an order is written from — a fresh price or a parked one. */
export interface PricedForOrder {
  lines: OrderLine[];
  subtotalINR: number;
  taxINR: number;
  totalINR: number;
  totalUSD: number;
  /** The coupon already taken off these lines, if any. */
  coupon?: AppliedCoupon | null;
}

export interface OrderDraft {
  priced: PricedForOrder;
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
  /** 'website' unless the order came from a marketplace. */
  channel?: 'website' | 'amazon' | 'flipkart' | 'meesho';
  /** The marketplace's own order ID. One ID is accepted once. */
  externalOrderId?: string | null;
  /** When the marketplace order was placed; now, otherwise. */
  createdAt?: string | null;
  /** False for marketplace orders: the marketplace tells its own customer. */
  sendEmails?: boolean;
}

// ---------------------------------------------------------------- the parked basket

/**
 * The basket exactly as it was priced when the payment window opened.
 *
 * Kept with the parked checkout so the order is written from what the client
 * was actually charged. Before, the cart was priced again when the browser came
 * back: a price edited, an offer ended or the last piece sold in those minutes
 * made the payment "not match", and the client was charged with no order.
 */
export function toSnapshot(priced: PricedForOrder): PricedForOrder {
  return {
    lines: priced.lines.map(l => ({
      product: {
        id: l.product.id,
        name: l.product.name,
        priceINR: l.product.priceINR,
        priceUSD: l.product.priceUSD ?? 0,
        image: l.product.image ?? null,
        category: l.product.category ?? null,
      },
      quantity: l.quantity,
      selectedMetal: l.selectedMetal,
      selectedSize: l.selectedSize,
    })),
    subtotalINR: priced.subtotalINR,
    taxINR: priced.taxINR,
    totalINR: priced.totalINR,
    totalUSD: priced.totalUSD,
    coupon: priced.coupon ?? null,
  };
}

export function fromSnapshot(value: unknown): PricedForOrder | null {
  const v = value as PricedForOrder | null;
  if (!v || !Array.isArray(v.lines) || v.lines.length === 0) return null;
  if (![v.subtotalINR, v.taxINR, v.totalINR].every(n => Number.isFinite(Number(n)))) return null;
  return v;
}

// ---------------------------------------------------------------- cash on delivery

/** Open cash-on-delivery orders one account may hold at once. */
export const MAX_OPEN_COD_ORDERS = 3;

/**
 * Why this account may not place a cash-on-delivery order now, or null.
 *
 * Nothing limited COD before: anyone could book any number of parcels they
 * never meant to pay for, and every refused parcel costs the shop the courier
 * both ways.
 */
export async function codProblem(env: Env, userId: string): Promise<string | null> {
  const db = getDb(env);

  const { data: account, error: accountErr } = await db
    .from('users')
    .select('cod_disabled')
    .eq('id', userId)
    .maybeSingle();
  if (!accountErr && account?.cod_disabled) {
    return 'Cash on delivery is not available on this account. Please pay online.';
  }

  const { count, error } = await db
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('payment_method', 'COD')
    .in('order_status', NOT_YET_SHIPPED);
  if (error) throw new Error(error.message);
  if ((count ?? 0) >= MAX_OPEN_COD_ORDERS) {
    return `You already have ${MAX_OPEN_COD_ORDERS} cash-on-delivery orders on the way. Please pay online, or wait for one to arrive.`;
  }
  return null;
}

// ---------------------------------------------------------------- writing an order

/**
 * The next order number, counted out by the database. Used only by the
 * fallback below; place_order counts its own.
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

/** The function does not exist yet: migration 024 has not been run. */
function missingFunction(err: any): boolean {
  return err?.code === 'PGRST202' || /could not find the function/i.test(String(err?.message ?? ''));
}

function orderRow(draft: OrderDraft) {
  const shippingINR = Math.max(0, Math.round(Number(draft.shippingINR) || 0));
  const codFeeINR = Math.max(0, Math.round(Number(draft.codFeeINR) || 0));
  return {
    user_id: draft.userId,
    customer_name: draft.customerName,
    customer_email: draft.customerEmail,
    customer_phone: draft.customerPhone,
    shipping_address: draft.shippingAddress,
    subtotal_inr: draft.priced.subtotalINR,
    tax_inr: draft.priced.taxINR,
    discount_inr: draft.priced.coupon?.discountINR ?? 0,
    shipping_inr: shippingINR,
    cod_fee_inr: codFeeINR,
    // What was actually charged: the goods, the delivery, and the cash fee.
    total_inr: draft.priced.totalINR + shippingINR + codFeeINR,
    total_usd: draft.priced.totalUSD,
    payment_method: draft.paymentMethod,
    payment_status: draft.paymentStatus,
    razorpay_order_id: draft.razorpayOrderId,
    razorpay_payment_id: draft.razorpayPaymentId,
    gift_wrapped: !!draft.giftWrapped,
    notes: draft.notes ?? null,
    order_status: 'Unfulfilled',
    channel: draft.channel ?? 'website',
    external_order_id: draft.externalOrderId ?? null,
    created_at: draft.createdAt ?? null,
    coupon_id: draft.priced.coupon?.id ?? null,
    coupon_code: draft.priced.coupon?.code ?? null,
    // Cash on delivery is refused when its coupon has just run out. A card
    // payment has already been taken and is never refused.
    coupon_strict: draft.paymentMethod === 'COD',
  };
}

/** The pre-024 insert: only columns that exist without migration 025. */
function legacyRow(draft: OrderDraft) {
  const { coupon_id: _a, coupon_code: _b, coupon_strict: _c, channel: _d, external_order_id: _e, created_at: _f, ...row } = orderRow(draft);
  return { ...row, order_status: 'Placed' };
}

function itemRows(draft: OrderDraft) {
  return draft.priced.lines.map(l => ({
    product_id: l.product.id,
    product_name: l.product.name,
    quantity: l.quantity,
    price_inr: l.product.priceINR,
    price_usd: l.product.priceUSD ?? 0,
    image: l.product.image ?? null,
    selected_metal: l.selectedMetal ?? null,
    selected_size: l.selectedSize ?? null,
  }));
}

/**
 * Writes an order, its lines and its stock — all of it, or none of it.
 *
 * Shared by the browser's confirmation and by Razorpay's webhook, which race
 * each other whenever a payment succeeds. The unique index on
 * razorpay_payment_id decides which one wins; the loser is told 'duplicate'.
 *
 * It used to be three separate writes, so a failure part-way left an order
 * with no lines, or stock that was never taken. The database function
 * place_order (migration 024) does it in one transaction.
 */
export async function writeOrder(env: Env, draft: OrderDraft) {
  const db = getDb(env);
  const { data, error } = await db.rpc('place_order', {
    p_order: orderRow(draft),
    p_items: itemRows(draft),
  });

  let id: string;
  if (error && missingFunction(error)) {
    console.error('place_order is missing — run migration 024. Writing the order the old way.');
    const legacy = await writeOrderLegacy(env, draft);
    if (legacy === 'duplicate') return legacy;
    id = legacy;
  } else {
    if (isDuplicatePayment(error)) return 'duplicate' as const;
    if (error && /COUPON_UNAVAILABLE/.test(error.message)) {
      throw new CartError(`The coupon ${draft.priced.coupon?.code ?? ''} has just been used up. Remove it and try again.`);
    }
    if (error || !data) throw new Error(error?.message ?? 'Order insert failed');
    if ((data as any).duplicate) return 'duplicate' as const;
    id = String((data as any).id);
    if ((data as any).oversold) {
      console.error(`OVERSOLD: order ${(data as any).order_number} took more than was on the shelf`);
    }
  }

  const { data: full } = await db.from('orders').select('*, order_items(*)').eq('id', id).single();
  const order = rowToOrder(full);

  // A mail failure is never allowed to undo an order that has been paid for.
  try {
    if (draft.sendEmails !== false) await sendOrderEmails(env, order);
  } catch (err) {
    console.error(`Order emails failed for ${order.orderNumber}:`, err);
  }

  return order;
}

/** The pre-024 way: three writes. Kept only so a deploy before the migration still sells. */
async function writeOrderLegacy(env: Env, draft: OrderDraft): Promise<string | 'duplicate'> {
  const db = getDb(env);
  const id = `ord-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const { error: orderErr } = await db
    .from('orders')
    .insert({ id, order_number: await nextOrderNumber(db), ...legacyRow(draft) });
  if (isDuplicatePayment(orderErr)) return 'duplicate';
  if (orderErr) throw new Error(orderErr.message);

  const { error: itemsErr } = await db
    .from('order_items')
    .insert(itemRows(draft).map(row => ({ order_id: id, ...row })));
  if (itemsErr) throw new Error(itemsErr.message);

  for (const line of draft.priced.lines) {
    const { data: taken, error } = await db.rpc('decrement_stock', {
      p_product_id: line.product.id,
      p_quantity: line.quantity,
    });
    if (error) console.error(`Stock update failed for ${line.product.id}: ${error.message}`);
    else if (taken === false) console.error(`OVERSOLD: order ${id} took ${line.quantity} x ${line.product.id}`);
  }
  return id;
}

// ---------------------------------------------------------------- stock on cancel and reopen

/**
 * Puts a cancelled order's pieces back on the shelf, exactly once.
 *
 * The flag lives on the order (stock_returned) and is flipped by the same
 * statement that moves the stock, so cancelling, reopening and cancelling again
 * can no longer add the same pieces twice.
 */
export async function returnOrderStock(env: Env, orderId: string, items: { product_id: string; quantity: number }[]) {
  const db = getDb(env);
  const { error } = await db.rpc('return_order_stock', { p_order_id: orderId });
  if (!error) return;
  if (!missingFunction(error)) throw new Error(error.message);
  for (const item of items) {
    const { error: stockErr } = await db.rpc('increment_stock', {
      p_product_id: item.product_id,
      p_quantity: item.quantity,
    });
    if (stockErr) console.error(`Could not restock ${item.product_id}: ${stockErr.message}`);
  }
}

/** Takes the pieces again when a cancelled order is brought back. */
export async function retakeOrderStock(env: Env, orderId: string) {
  const { error } = await getDb(env).rpc('retake_order_stock', { p_order_id: orderId });
  if (error && !missingFunction(error)) throw new Error(error.message);
  if (error) console.error(`Order ${orderId} reopened before migration 024: stock not taken again`);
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
