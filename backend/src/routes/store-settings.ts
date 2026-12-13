import { Hono } from 'hono';
import { currentUser, optionalAuth, requireAdmin } from '../lib/auth';
import { getShippingSettings, saveShippingSettings, getPriceTierSettings, savePriceTierSettings } from '../lib/settings';
import { quoteShipping } from '../lib/shipping';
import { getOffers, saveOffers } from '../lib/offers';
import { withinRate, TOO_MANY, CartError } from '../lib/http';
import type { AppEnv } from '../lib/http';
import { priceItems } from '../lib/pricing';
import type { AppliedCoupon, IncomingItem } from '../lib/pricing';

const app = new Hono<AppEnv>();

/**
 * What delivery will cost, asked before anything is bought.
 *
 * Public, because the checkout has to show a total before a client signs in.
 * It reveals only a price, and prices are on the shelf already.
 */
app.post('/api/shipping/quote', optionalAuth, async c => {
  // Each of these asks eighteen couriers for a price; a loop would burn the
  // maison's Shipmozo quota for nothing.
  if (!(await withinRate(c, 'quote', 60))) {
    return c.json({ error: TOO_MANY }, 429);
  }
  const body = await c.req.json<{
    items?: IncomingItem[];
    pincode?: string;
    paymentMethod?: string;
    goodsINR?: number;
    couponCode?: string;
  }>().catch(() => ({} as any));

  const cod = body.paymentMethod === 'COD';
  const settings = await getShippingSettings(c.env);

  // The cart is priced here when it is given, so the free-delivery threshold
  // cannot be reached by a browser claiming a larger basket than it has.
  let goodsINR = 0;
  let pieces = 1;
  // A coupon typed at checkout is checked here too, so the total shown is the
  // one that will be charged. One that does not apply is reported, not fatal.
  let coupon: AppliedCoupon | null = null;
  let couponError: string | null = null;
  if (Array.isArray(body.items) && body.items.length > 0) {
    try {
      let priced;
      if (body.couponCode) {
        try {
          priced = await priceItems(c.env, body.items, {
            couponCode: body.couponCode,
            userId: currentUser(c)?.sub ?? null,
          });
          coupon = priced.coupon;
        } catch (err) {
          if (!(err instanceof CartError)) throw err;
          couponError = err.message;
        }
      }
      priced ??= await priceItems(c.env, body.items);
      goodsINR = priced.totalINR;
      pieces = priced.lines.reduce((n, l) => n + l.quantity, 0);
    } catch {
      // An unpriceable cart still deserves a delivery estimate.
      goodsINR = 0;
    }
  }

  const quote = await quoteShipping(c.env, {
    pincode: body.pincode,
    cod,
    goodsINR,
    pieces,
    settings,
  });

  return c.json({
    shippingINR: quote.shippingINR,
    codFeeINR: quote.codFeeINR,
    source: quote.source,
    courier: quote.courier ?? null,
    estimatedDelivery: quote.estimatedDelivery ?? null,
    freeAboveINR: settings.freeAboveINR,
    goodsINR,
    coupon,
    couponError,
  });
});

app.get('/api/settings/tiers', requireAdmin, async c =>
  c.json(await getPriceTierSettings(c.env))
);

app.put('/api/settings/tiers', requireAdmin, async c => {
  const body = await c.req.json();
  try {
    return c.json(await savePriceTierSettings(c.env, body));
  } catch (err: any) {
    throw new CartError(err?.message ?? 'Those thresholds do not work together');
  }
});

/** Public, so the storefront can label and link the bands without guessing. */

app.get('/api/offers', async c =>
  c.json((await getOffers(c.env)).filter(o => o.active))
);

app.get('/api/settings/offers', requireAdmin, async c => c.json(await getOffers(c.env)));

/** The panel sends the whole list; it is checked and stored as one. */
app.put('/api/settings/offers', requireAdmin, async c => {
  const body = await c.req.json().catch(() => null);
  try {
    return c.json(await saveOffers(c.env, body));
  } catch (err: any) {
    throw new CartError(err?.message ?? 'Could not save the offers');
  }
});

app.get('/api/tiers', async c => {
  const tiers = await getPriceTierSettings(c.env);
  // The bounds travel with the band so the storefront can tell which bands
  // hold nothing: a "Premium" button that always opens an empty page reads as
  // a broken shop, not an empty shelf.
  return c.json([
    {
      id: 'classic',
      name: 'Classic',
      description: `Under ₹${tiers.classicUnder}`,
      minINR: 0,
      maxINR: tiers.classicUnder - 1,
    },
    {
      id: 'standard',
      name: 'Standard',
      description: `₹${tiers.classicUnder} – ₹${tiers.premiumAbove}`,
      minINR: tiers.classicUnder,
      maxINR: tiers.premiumAbove,
    },
    {
      id: 'premium',
      name: 'Premium',
      description: `Above ₹${tiers.premiumAbove}`,
      minINR: tiers.premiumAbove + 1,
      maxINR: null,
    },
  ]);
});

app.get('/api/settings/shipping', requireAdmin, async c =>
  c.json(await getShippingSettings(c.env))
);

app.put('/api/settings/shipping', requireAdmin, async c => {
  const body = await c.req.json();
  return c.json(await saveShippingSettings(c.env, body));
});


export default app;
