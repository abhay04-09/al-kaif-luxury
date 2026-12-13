import { Hono } from 'hono';
import { getDb } from '../lib/db';
import { requireAdmin } from '../lib/auth';
import { withinRate, TOO_MANY } from '../lib/http';
import type { AppEnv } from '../lib/http';

const app = new Hono<AppEnv>();

// ---------------------------------------------------------------- currency rates

// Live exchange rates with INR as the base, from open.er-api.com (free, no key).
// Cloudflare caches the upstream response for 6 hours so we stay well within limits.
app.get('/api/rates', async c => {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/INR', {
      cf: { cacheTtl: 21600, cacheEverything: true },
    } as RequestInit);
    if (!res.ok) throw new Error(`Rates upstream returned ${res.status}`);
    const data: any = await res.json();
    if (data?.result !== 'success' || !data?.rates) throw new Error('Bad rates payload');
    return c.json(
      { base: 'INR', rates: data.rates, updated: data.time_last_update_utc ?? null },
      200,
      { 'Cache-Control': 'public, max-age=3600' }
    );
  } catch (err) {
    console.error('Rates fetch failed, serving fallback:', err);
    // Approximate fallback so the shop still works if the rates API is down
    return c.json({
      base: 'INR',
      rates: { INR: 1, USD: 0.012, EUR: 0.011, GBP: 0.0094, AED: 0.044, SAR: 0.045, SGD: 0.016, AUD: 0.018, CAD: 0.016, JPY: 1.78 },
      updated: null,
      fallback: true,
    });
  }
});

// ---------------------------------------------------------------- customers

app.get('/api/users', requireAdmin, async c => {
  const db = getDb(c.env);
  const { data: users, error } = await db
    .from('users')
    .select('id, name, email, phone, role, avatar, address, created_at, password_hash')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);

  const { data: orders } = await db
    .from('orders')
    .select('user_id, customer_email, total_inr, payment_status, created_at');

  return c.json(
    (users ?? []).map(({ password_hash, created_at, ...user }) => {
      // Orders are matched on email as well as id, so a purchase made as a
      // guest still shows against the account that later used that address.
      const theirs = (orders ?? []).filter(
        o =>
          (o.user_id && o.user_id === user.id) ||
          (!!user.email &&
            String(o.customer_email ?? '').trim().toLowerCase() === user.email)
      );

      return {
        ...user,
        createdAt: created_at,
        // A row carrying no password was created by Google sign-in.
        signUpMethod: password_hash ? 'Email' : 'Google',
        orderCount: theirs.length,
        totalSpentINR: theirs
          .filter(o => o.payment_status === 'Paid')
          .reduce((sum, o) => sum + Number(o.total_inr ?? 0), 0),
        lastOrderAt: theirs.reduce<string | null>(
          (latest, o) => (!latest || String(o.created_at) > latest ? String(o.created_at) : latest),
          null
        ),
      };
    })
  );
});

// ---------------------------------------------------------------- newsletter

app.get('/api/newsletter', requireAdmin, async c => {
  const db = getDb(c.env);
  const { data, error } = await db
    .from('newsletter_subscribers')
    .select('id, email, subscribed_at')
    .order('subscribed_at', { ascending: false });
  if (error) throw new Error(error.message);
  return c.json(data ?? []);
});

app.post('/api/newsletter', async c => {
  if (!(await withinRate(c, 'newsletter', 5))) {
    return c.json({ error: TOO_MANY }, 429);
  }
  const { email } = await c.req.json();
  if (!email || !String(email).includes('@')) return c.json({ error: 'A valid email is required' }, 400);
  const db = getDb(c.env);
  const { error } = await db
    .from('newsletter_subscribers')
    .upsert({ email: String(email).trim().toLowerCase() }, { onConflict: 'email', ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  return c.json({ success: true, message: 'Subscribed to the AL-KAIFF newsletter' });
});


export default app;
