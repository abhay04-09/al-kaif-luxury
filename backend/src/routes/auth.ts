import { Hono } from 'hono';
import type { Env } from '../env';
import { getDb } from '../lib/db';
import { hashPassword, verifyPassword } from '../lib/passwords';
import { createToken, requireAuth, optionalAuth, currentUser } from '../lib/auth';
import { withinRate, TOO_MANY } from '../lib/http';
import type { AppEnv } from '../lib/http';

const app = new Hono<AppEnv>();

// ---------------------------------------------------------------- auth

app.post('/api/auth/register', async c => {
  if (!(await withinRate(c, 'register', 5))) {
    return c.json({ error: TOO_MANY }, 429);
  }
  const { name, email, password, phone } = await c.req.json();
  if (!name || !email || !password) return c.json({ error: 'Name, email and password are required' }, 400);
  if (String(password).length < 8) return c.json({ error: 'Password must be at least 8 characters' }, 400);

  const db = getDb(c.env);
  const normalizedEmail = String(email).trim().toLowerCase();
  const { data: existing } = await db.from('users').select('id').eq('email', normalizedEmail).maybeSingle();
  if (existing) return c.json({ error: 'An account with this email already exists' }, 409);

  const { data: user, error } = await db
    .from('users')
    .insert({
      name: String(name).trim(),
      email: normalizedEmail,
      phone: phone ?? null,
      password_hash: await hashPassword(String(password)),
      role: 'customer',
    })
    .select('id, name, email, phone, role, avatar, address')
    .single();
  if (error || !user) throw new Error(error?.message ?? 'Insert failed');

  const token = await createToken(user, c.env.JWT_SECRET);
  return c.json({ user, token }, 201);
});

app.post('/api/auth/login', async c => {
  // Keyed on the address as well as the IP, so guessing at one account is
  // stopped without locking out a whole office behind one router.
  const { email, password } = await c.req.json();
  if (!(await withinRate(c, `login:${String(email ?? '').toLowerCase()}`, 8))) {
    return c.json({ error: TOO_MANY }, 429);
  }
  if (!email || !password) return c.json({ error: 'Email and password are required' }, 400);

  const db = getDb(c.env);
  const { data: user } = await db
    .from('users')
    .select('id, name, email, phone, role, avatar, address, password_hash')
    .eq('email', String(email).trim().toLowerCase())
    .maybeSingle();

  if (!user || !(await verifyPassword(String(password), user.password_hash))) {
    return c.json({ error: 'Invalid email or password' }, 401);
  }

  const { password_hash: _ph, ...safeUser } = user;
  const token = await createToken(safeUser, c.env.JWT_SECRET);
  return c.json({ user: safeUser, token });
});

/**
 * Reads a Supabase token and insists it came from the sign-in we asked for.
 *
 * Supabase issues one shape of token for every method it supports, and this
 * API accepted any of them. A token minted by an ordinary email-and-password
 * signup was enough to pass through the Google endpoint and be handed a
 * session under whatever address it carried — including, if the project ever
 * had e-mail confirmation switched off, an administrator's.
 *
 * So the provider is checked, not assumed. Nothing else about the token is
 * trusted: the identity used is the one Supabase returns, never the one the
 * browser claims.
 */
async function verifySupabaseToken(
  env: Env,
  accessToken: string,
  expectedProvider: 'google' | 'phone'
): Promise<{ ok: true; profile: any } | { ok: false; reason: string }> {
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    },
  });
  if (!res.ok) return { ok: false, reason: 'could not be verified' };

  const profile: any = await res.json();
  const providers: string[] = profile?.app_metadata?.providers ?? [
    profile?.app_metadata?.provider,
  ];

  if (!providers.includes(expectedProvider)) {
    console.error(
      `Rejected a ${providers.join('/')} token at the ${expectedProvider} endpoint`
    );
    return { ok: false, reason: 'could not be verified' };
  }

  // An address nobody has proved they can read is not an identity.
  if (expectedProvider === 'google' && !profile?.email_confirmed_at) {
    return { ok: false, reason: 'has an unverified email address' };
  }
  if (expectedProvider === 'phone' && !profile?.phone_confirmed_at) {
    return { ok: false, reason: 'has an unverified mobile number' };
  }

  return { ok: true, profile };
}

app.post('/api/auth/google', async c => {
  if (!(await withinRate(c, 'google', 20))) {
    return c.json({ error: TOO_MANY }, 429);
  }
  const { accessToken } = await c.req.json();
  if (!accessToken) return c.json({ error: 'Missing Google sign-in token' }, 400);

  const verified = await verifySupabaseToken(c.env, accessToken, 'google');
  if (!verified.ok) {
    return c.json({ error: `Google sign-in ${verified.reason}` }, 401);
  }
  const profile = verified.profile;
  const email = String(profile?.email ?? '').trim().toLowerCase();
  if (!email) return c.json({ error: 'Google account has no email address' }, 400);

  const meta = profile.user_metadata ?? {};
  const db = getDb(c.env);

  // An existing account keeps its row — and its role — so signing in with Google
  // can never quietly hand someone a fresh customer account they already had, or
  // strip an administrator of their access.
  const { data: existing } = await db
    .from('users')
    .select('id, name, email, phone, role, avatar, address')
    .eq('email', email)
    .maybeSingle();

  let user = existing;
  if (!user) {
    const { data: created, error } = await db
      .from('users')
      .insert({
        name: String(meta.full_name ?? meta.name ?? email.split('@')[0]).trim(),
        email,
        avatar: meta.avatar_url ?? meta.picture ?? null,
        role: 'customer',
      })
      .select('id, name, email, phone, role, avatar, address')
      .single();
    if (error || !created) throw new Error(error?.message ?? 'Could not create the account');
    user = created;
  }

  const token = await createToken(user, c.env.JWT_SECRET);
  return c.json({ user, token });
});

app.post('/api/auth/phone', async c => {
  if (!(await withinRate(c, 'phone', 20))) {
    return c.json({ error: TOO_MANY }, 429);
  }
  const { accessToken, name } = await c.req.json();
  if (!accessToken) return c.json({ error: 'Missing sign-in token' }, 400);

  const verified = await verifySupabaseToken(c.env, accessToken, 'phone');
  if (!verified.ok) {
    return c.json({ error: `Mobile sign-in ${verified.reason}` }, 401);
  }
  const profile = verified.profile;
  const phone = String(profile?.phone ?? '').replace(/\D/g, '');
  if (!phone) return c.json({ error: 'That sign-in carried no mobile number' }, 400);

  const e164 = `+${phone}`;
  const national = phone.slice(-10);
  const db = getDb(c.env);

  // Numbers already on file were typed by hand and may be stored without the
  // country code, so an existing client is matched on the last ten digits
  // rather than being handed a second, empty account.
  const { data: candidates } = await db
    .from('users')
    .select('id, name, email, phone, role, avatar, address')
    .ilike('phone', `%${national}`);

  let user = (candidates ?? []).find(
    row => String(row.phone ?? '').replace(/\D/g, '').slice(-10) === national
  );

  if (user) {
    // Settle the number into a single canonical form now that it is verified.
    if (user.phone !== e164) {
      await db.from('users').update({ phone: e164 }).eq('id', user.id);
      user = { ...user, phone: e164 };
    }
  } else {
    const { data: created, error } = await db
      .from('users')
      .insert({
        name: String(name ?? '').trim() || `Client ${national.slice(-4)}`,
        phone: e164,
        role: 'customer',
      })
      .select('id, name, email, phone, role, avatar, address')
      .single();
    if (error || !created) throw new Error(error?.message ?? 'Could not create the account');
    user = created;
  }

  const token = await createToken(user, c.env.JWT_SECRET);
  return c.json({ user, token });
});

app.put('/api/auth/me', requireAuth, async c => {
  const payload = currentUser(c)!;
  const { name, phone, address } = await c.req.json();

  const patch: Record<string, unknown> = {};
  if (name !== undefined) {
    const trimmed = String(name).trim();
    if (!trimmed) return c.json({ error: 'A name is required' }, 400);
    patch.name = trimmed;
  }
  if (address !== undefined) patch.address = String(address).trim() || null;
  if (phone !== undefined) {
    const digits = String(phone).replace(/\D/g, '');
    if (!digits) {
      patch.phone = null;
    } else if (digits.length < 10) {
      return c.json({ error: 'That mobile number looks too short' }, 400);
    } else {
      // Numbers verified by OTP are stored in E.164; keeping one shape means a
      // client cannot end up with two accounts for the same number.
      patch.phone = `+${digits.length === 10 ? `91${digits}` : digits}`;
    }
  }

  if (Object.keys(patch).length === 0) return c.json({ error: 'Nothing to update' }, 400);

  const db = getDb(c.env);

  // The unique index compares stored text, and a number written '8347016843'
  // by hand is the same number as '+918347016843' from an OTP. Matching on the
  // last ten digits is what actually stops one person holding two accounts.
  if (typeof patch.phone === 'string') {
    const national = patch.phone.replace(/\D/g, '').slice(-10);
    const { data: clashes } = await db
      .from('users')
      .select('id, phone')
      .ilike('phone', `%${national}`);
    const taken = (clashes ?? []).some(
      row =>
        row.id !== payload.sub &&
        String(row.phone ?? '').replace(/\D/g, '').slice(-10) === national
    );
    if (taken) {
      return c.json({ error: 'That mobile number is already on another account' }, 409);
    }
  }

  const { data: user, error } = await db
    .from('users')
    .update(patch)
    .eq('id', payload.sub)
    .select('id, name, email, phone, role, avatar, address')
    .single();

  // 23505: the unique index on phone — that number is already on another account.
  if (error?.code === '23505') {
    return c.json({ error: 'That mobile number is already on another account' }, 409);
  }
  if (error || !user) throw new Error(error?.message ?? 'Could not save your details');

  return c.json({ user });
});

app.get('/api/auth/me', optionalAuth, async c => {
  const payload = currentUser(c);
  if (!payload) return c.json({ user: null });
  const db = getDb(c.env);
  const { data: user } = await db
    .from('users')
    .select('id, name, email, phone, role, avatar, address')
    .eq('id', payload.sub)
    .maybeSingle();
  return c.json({ user: user ?? null });
});


export default app;
