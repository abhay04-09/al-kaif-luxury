/**
 * The shop's live catalogue, kept as one file in R2.
 *
 * Every product list used to be read from Supabase, the whole catalogue each
 * time (835 pieces, about 1.2 MB). The free plan allows 5 GB a month of data
 * out of Supabase, and the shop went through 11 GB in two weeks. Reads from R2
 * inside the Worker cost nothing, so the catalogue is read from Supabase once,
 * saved to R2, and every list after that is cut from the saved copy.
 *
 * The copy is thrown away when something that changes the catalogue happens
 * (an admin edit, an order, a status change — see `catalogueChanged`), and is
 * never used once it is older than MAX_AGE_MS, which also catches edits made
 * straight in the Supabase dashboard.
 *
 * A rebuild that began before a change and finished after it would save stale
 * rows over the fresh state. So a change writes a small "changed at" marker,
 * each copy records when its read began, and a copy that began before the
 * latest change is ignored.
 */
import type { Env } from '../env';
import { getDb } from './db';
import { fetchAll } from './fetch-all';

export const SNAPSHOT_KEY = 'cache/catalogue.json';
export const CHANGED_KEY = 'cache/catalogue-changed';
/** The prefix the public image route refuses to serve. */
export const CACHE_PREFIX = 'cache/';

const MAX_AGE_MS = 10 * 60_000;
/** How long an instance trusts the copy in its memory without asking R2. */
const MEMORY_MS = 30_000;

type Snapshot = { readStartedAt: number; rows: any[] };

let memory: { at: number; snapshot: Snapshot } | null = null;
let loading: Promise<any[]> | null = null;

/**
 * Every product that is not archived, newest first, as raw database rows.
 * `defer` lets the save to R2 finish after the answer has gone.
 */
export async function catalogueRows(env: Env, defer: (p: Promise<unknown>) => void): Promise<any[]> {
  if (memory && Date.now() - memory.at < MEMORY_MS) return memory.snapshot.rows;
  // Requests arriving together on one instance share one load.
  loading ??= load(env, defer).finally(() => {
    loading = null;
  });
  return loading;
}

async function load(env: Env, defer: (p: Promise<unknown>) => void): Promise<any[]> {
  const bucket = env.IMAGES;
  if (bucket) {
    try {
      const [saved, changed] = await Promise.all([bucket.get(SNAPSHOT_KEY), bucket.get(CHANGED_KEY)]);
      if (saved) {
        const snapshot = (await saved.json()) as Snapshot;
        const changedAt = changed ? Number(await changed.text()) || 0 : 0;
        const fresh = Date.now() - snapshot.readStartedAt < MAX_AGE_MS;
        if (fresh && snapshot.readStartedAt > changedAt && Array.isArray(snapshot.rows)) {
          memory = { at: Date.now(), snapshot };
          return snapshot.rows;
        }
      }
    } catch (err) {
      // A broken or missing copy is no reason to fail the shop: read the database.
      console.error('catalogue snapshot unreadable', err);
    }
  }

  const readStartedAt = Date.now();
  const rows = await fetchAll<any>((from, to) =>
    getDb(env)
      .from('products')
      .select('*')
      .eq('archived', false)
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to)
  );
  const snapshot: Snapshot = { readStartedAt, rows };
  memory = { at: Date.now(), snapshot };
  if (bucket) {
    defer(
      bucket
        .put(SNAPSHOT_KEY, JSON.stringify(snapshot), { httpMetadata: { contentType: 'application/json' } })
        .catch((err: unknown) => console.error('catalogue snapshot not saved', err))
    );
  }
  return rows;
}

/** Something that may change the catalogue has happened: no copy made before now is used. */
export function catalogueChanged(env: Env, defer: (p: Promise<unknown>) => void): void {
  memory = null;
  if (!env.IMAGES) return;
  defer(
    env.IMAGES.put(CHANGED_KEY, String(Date.now())).catch((err: unknown) =>
      console.error('catalogue change not recorded', err)
    )
  );
}

/** For tests. */
export function forgetCatalogueMemory(): void {
  memory = null;
  loading = null;
}
