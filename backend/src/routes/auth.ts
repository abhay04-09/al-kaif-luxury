import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Env } from '../env';
import { getDb } from '../lib/db';
import { hashPassword, verifyPassword } from '../lib/passwords';
import { createToken, requireAuth, optionalAuth, currentUser } from '../lib/auth';
import { withinRate, TOO_MANY } from '../lib/http';
import type { AppEnv } from '../lib/http';
import { canonicalPhone, e164, samePhone } from '../lib/phone';

const app = new Hono<AppEnv>();

/** What the browser is told about an account. */
const PUBLIC_FIELDS = 'id, name, email, phone, role, avatar, address';
/** What the API reads to decide who someone is. Never sent to the browser. */
const ACCOUNT_FIELDS = `${PUBLIC_FIELDS}, token_version, phone_verified_at, email_verified_at, password_hash`;

type AccountRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: 'customer' | 'admin';
  avatar: string | null;
  address: string | null;
  token_version?: number | null;
  phone_verified_at?: string | null;
  email_verified_at?: string | null;
  password_hash?: string | null;
};

function publicUser(row: AccountRow) {
  const { token_version: _v, phone_verified_at: _p, email_verified_at: _e, password_hash: _h, ...user } =
    row;
  return user;
}

async function signedIn(c: Context<AppEnv>, row: AccountRow, status: 200 | 201 = 200) {
  const token = await createToken(row, c.env.JWT_SECRET);
  return c.json({ user: publicUser(row), token }, status);
}

/** Every account whose number is the same number as this one, in any typed form. */
async function accountsWithPhone(env: Env, phone: string): Promise<AccountRow[]> {
  const canonical = canonicalPhone(phone);
  if (!canonical) return [];
  const { data, error } = await getDb(env)
    .from('users')
    .select(ACCOUNT_FIELDS)
    .ilike('phone', `%${canonical.slice(-10)}`);
  if (error) throw new Error(error.message);
  return ((data ?? []) as AccountRow[]).filter(row => samePhone(row.phone, canonical));
}

// ---------------------------------------------------------------- email and password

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

  // A number typed here is stored, but not as proof of anything: it is only
  // verified by an OTP sign-in. And it may not be one another account has.
  let storedPhone: string | null = null;
  if (phone) {
    storedPhone = e164(phone);
    if (storedPhone && (await accountsWithPhone(c.env, storedPhone)).length > 0) storedPhone = null;
  }

  const { data: user, error } = await db
    .from('users')
    .insert({
      name: String(name).trim(),
      email: normalizedEmail,
      phone: storedPhone,
      password_hash: await hashPassword(String(password)),
      role: 'customer',
      // Nobody has shown they can read this inbox. Google sign-in with this
      // address later will take the account over from the password, not join it.
      email_verified_at: null,
      phone_verified_at: null,
    })
    .select(ACCOUNT_FIELDS)
    .single();
  if (error || !user) throw new Error(error?.message ?? 'Insert failed');

  return signedIn(c, user as AccountRow, 201);
});

app.post('/api/auth/login', async c => {
  // Keyed on the address as well as the IP, so guessing at one account is
  // stopped without locking out a whole office behind one router.
  const { email, password } = await c.req.json();
  if (!(await withinRate(c, `login:${String(email ?? '').toLowerCase()}`, 8))) {
    return c.json({ error: TOO_MANY }, 429);
  }
  if (!email || !password) return c.json({ error: 'Email and password are required' }, 400);

  const { data: user } = await getDb(c.env)
    .from('users')
    .select(ACCOUNT_FIELDS)
    .eq('email', String(email).trim().toLowerCase())
    .maybeSingle();

  // An account with no password (Google, mobile) cannot be opened with one.
  if (!user?.password_hash || !(await verifyPassword(String(password), user.password_hash))) {
    return c.json({ error: 'Invalid email or password' }, 401);
  }
  return signedIn(c, user as AccountRow);
});

/** Signs this account out on every device: every token issued so far stops working. */
app.post('/api/auth/logout-all', requireAuth, async c => {
  const me = currentUser(c)!;
  const db = getDb(c.env);
  const { data: row } = await db.from('users').select('token_version').eq('id', me.sub).maybeSingle();
  const { error } = await db
    .from('users')
    .update({ token_version: Number(row?.token_version ?? 0) + 1 })
    .eq('id', me.sub);
  if (error) throw new Error(error.message);
  return c.json({ success: true });
});

// ---------------------------------------------------------------- Google and mobile (via Supabase)

/**
 * Reads a Supabase token and insists it came from the sign-in we asked for.
 *
 * Supabase issues one shape of token for every method it supports, so the
 * provider is checked, not assumed, and the identity used is the one Supabase
 * returns, never the one the browser claims.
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
    console.error(`Rejected a ${providers.join('/')} token at the ${expectedProvider} endpoint`);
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
  const now = new Date().toISOString();

  const { data: existing } = await db.from('users').select(ACCOUNT_FIELDS).eq('email', email).maybeSingle();

  if (existing) {
    let row = existing as AccountRow;
    if (!row.email_verified_at) {
      // Google has now proved who owns this address. If the account was made
      // with a password by someone who never proved it, that password could be
      // anyone's — the classic way to sit in wait inside a stranger's account.
      // The password goes, every old session is signed out, and the account
      // belongs to the person Google vouched for. An owner who did set that
      // password simply carries on with Google.
      const patch: Record<string, unknown> = { email_verified_at: now };
      if (row.password_hash) {
        patch.password_hash = null;
        patch.token_version = Number(row.token_version ?? 0) + 1;
      }
      const { data: updated, error } = await db
        .from('users')
        .update(patch)
        .eq('id', row.id)
        .select(ACCOUNT_FIELDS)
        .single();
      if (error || !updated) throw new Error(error?.message ?? 'Could not update the account');
      row = updated as AccountRow;
    }
    // An existing account keeps its row and its role.
    return signedIn(c, row);
  }

  const { data: created, error } = await db
    .from('users')
    .insert({
      name: String(meta.full_name ?? meta.name ?? email.split('@')[0]).trim(),
      email,
      avatar: meta.avatar_url ?? meta.picture ?? null,
      role: 'customer',
      email_verified_at: now,
    })
    .select(ACCOUNT_FIELDS)
    .single();
  if (error || !created) throw new Error(error?.message ?? 'Could not create the account');
  return signedIn(c, created as AccountRow);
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
  const phone = e164(verified.profile?.phone);
  if (!phone) return c.json({ error: 'That sign-in carried no mobile number' }, 400);

  const db = getDb(c.env);
  const now = new Date().toISOString();
  const matches = await accountsWithPhone(c.env, phone);

  // Only an account whose number was itself proved by OTP is this person's.
  // A number merely typed into a form proves nothing — anyone could have typed
  // someone else's, and waited for them to sign in.
  const owner = matches.find(row => row.phone_verified_at);
  if (owner) {
    if (owner.phone !== phone) {
      await db.from('users').update({ phone }).eq('id', owner.id);
      owner.phone = phone;
    }
    return signedIn(c, owner);
  }

  // The number sits, unproven, on other accounts. It is released from them:
  // the person holding the phone is the one who owns the number.
  for (const row of matches) {
    const { error } = await db.from('users').update({ phone: null }).eq('id', row.id);
    if (error) throw new Error(error.message);
    console.log(`Released unverified number from account ${row.id} to an OTP sign-in`);
  }

  const { data: created, error } = await db
    .from('users')
    .insert({
      name: String(name ?? '').trim() || `Client ${phone.slice(-4)}`,
      phone,
      phone_verified_at: now,
      role: 'customer',
    })
    .select(ACCOUNT_FIELDS)
    .single();
  if (error || !created) throw new Error(error?.message ?? 'Could not create the account');
  return signedIn(c, created as AccountRow);
});

// ---------------------------------------------------------------- the client's own details

app.put('/api/auth/me', requireAuth, async c => {
  const payload = currentUser(c)!;
  const { name, phone, address } = await c.req.json();
  const db = getDb(c.env);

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
      patch.phone_verified_at = null;
    } else {
      const stored = e164(phone);
      if (!stored) return c.json({ error: 'That mobile number looks too short' }, 400);

      const { data: me } = await db.from('users').select('phone').eq('id', payload.sub).maybeSingle();
      if (!samePhone(me?.phone, stored)) {
        const taken = (await accountsWithPhone(c.env, stored)).some(row => row.id !== payload.sub);
        if (taken) {
          return c.json({ error: 'That mobile number is already on another account' }, 409);
        }
        patch.phone = stored;
        // A new number is a typed number until an OTP proves it.
        patch.phone_verified_at = null;
      }
    }
  }

  if (Object.keys(patch).length === 0) {
    const { data: user } = await db.from('users').select(PUBLIC_FIELDS).eq('id', payload.sub).maybeSingle();
    return c.json({ user });
  }

  const { data: user, error } = await db
    .from('users')
    .update(patch)
    .eq('id', payload.sub)
    .select(PUBLIC_FIELDS)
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
  const { data: user } = await getDb(c.env)
    .from('users')
    .select(PUBLIC_FIELDS)
    .eq('id', payload.sub)
    .maybeSingle();
  return c.json({ user: user ?? null });
});

export default app;
