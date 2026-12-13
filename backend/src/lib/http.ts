import type { Context } from 'hono';
import type { Env } from '../env';
import { getDb } from './db';

export type AppEnv = { Bindings: Env };

/**
 * Refuses a caller who is asking too often.
 *
 * Nothing here was limited before: a login endpoint took unlimited password
 * guesses, and the public quote and newsletter routes could be run in a loop
 * by anyone. Keyed on the client's IP, and open by design if the limiter is
 * unavailable — a shop that cannot sell is worse than one being hammered.
 */
export async function withinRate(
  c: Context<AppEnv>,
  bucket: string,
  limit: number,
  windowSeconds = 60
): Promise<boolean> {
  const ip =
    c.req.header('CF-Connecting-IP') ?? c.req.header('X-Forwarded-For') ?? 'unknown';
  try {
    const { data, error } = await getDb(c.env).rpc('rate_hit', {
      p_key: `${bucket}:${ip}`.slice(0, 200),
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) {
      console.error(`Rate limiter unavailable: ${error.message}`);
      return true;
    }
    return data !== false;
  } catch {
    return true;
  }
}

export const TOO_MANY = 'Too many attempts. Please wait a minute and try again.';

/**
 * A problem with what the client is trying to buy, rather than a fault of ours:
 * an empty bag, a piece withdrawn from sale, more asked for than exists. The
 * client can act on these, so the reason is told to them plainly.
 */
export class CartError extends Error {}
