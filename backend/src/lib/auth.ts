import { Context, Next } from 'hono';
import { sign, verify } from 'hono/jwt';
import type { Env } from '../env';
import { getDb } from './db';

export interface TokenPayload {
  sub: string;
  /** Null for an account created from a mobile number, which carries no email. */
  email: string | null;
  name: string;
  role: 'customer' | 'admin';
  /** The account's token_version when this token was issued. */
  ver: number;
  exp: number;
  [key: string]: unknown;
}

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 2;

export interface TokenUser {
  id: string;
  email: string | null;
  name: string;
  role: 'customer' | 'admin';
  token_version?: number | null;
}

export async function createToken(user: TokenUser, secret: string): Promise<string> {
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email ?? null,
    name: user.name,
    role: user.role,
    ver: Number(user.token_version ?? 0),
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
  };
  return sign(payload, secret);
}

/**
 * Reads the bearer token and checks it against the account as it is now.
 *
 * A signature alone used to be enough, which meant a token could not be taken
 * back: a stolen one, or an administrator's after their access was removed,
 * kept working for two days. Now every request looks the account up — the role
 * comes from the database, not from the token, and a token issued before the
 * account's token_version was raised is refused.
 */
async function readToken(c: Context<{ Bindings: Env }>): Promise<TokenPayload | null> {
  const header = c.req.header('Authorization');
  if (!header || !header.startsWith('Bearer ')) return null;
  let payload: TokenPayload;
  try {
    payload = (await verify(header.slice(7), c.env.JWT_SECRET, 'HS256')) as TokenPayload;
  } catch {
    return null;
  }

  const { data: account, error } = await getDb(c.env)
    .from('users')
    .select('role, token_version')
    .eq('id', payload.sub)
    .maybeSingle();
  if (error) {
    // Before migration 024 the column does not exist; fall back to the token
    // alone rather than sign every client out.
    if (/token_version/.test(error.message)) return payload;
    throw new Error(`Could not check the session: ${error.message}`);
  }
  if (!account) return null;
  if (Number(account.token_version ?? 0) !== Number(payload.ver ?? 0)) return null;

  return { ...payload, role: account.role === 'admin' ? 'admin' : 'customer' };
}

export async function optionalAuth(c: Context<{ Bindings: Env }>, next: Next) {
  c.set('user' as never, (await readToken(c)) as never);
  await next();
}

export async function requireAuth(c: Context<{ Bindings: Env }>, next: Next) {
  const user = await readToken(c);
  if (!user) return c.json({ error: 'Please sign in first' }, 401);
  c.set('user' as never, user as never);
  await next();
}

export async function requireAdmin(c: Context<{ Bindings: Env }>, next: Next) {
  const user = await readToken(c);
  if (!user) return c.json({ error: 'Please sign in first' }, 401);
  if (user.role !== 'admin') return c.json({ error: 'Admin access required' }, 403);
  c.set('user' as never, user as never);
  await next();
}

export function currentUser(c: Context): TokenPayload | null {
  return (c.get('user' as never) as TokenPayload | undefined) ?? null;
}
