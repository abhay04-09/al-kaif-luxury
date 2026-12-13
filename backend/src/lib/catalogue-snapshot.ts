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

// v2 adds collections. A new key, so the Worker live before it and this one
// never read each other's copy.
export const SNAPSHOT_KEY = 'cache/catalogue-v2.json';
export const CHANGED_KEY = 'cache/catalogue-changed';
/** The prefix the public image route refuses to serve. */
export const CACHE_PREFIX = 'cache/';

const MAX_AGE_MS = 10 * 60_000;
/** How long an instance trusts the copy in its memory without asking R2. */
const MEMORY_MS = 30_000;

export type SavedCollection = {
  id: string;
  name: string;
  description: string | null;
  image: string | null;
  seo_title: string | null;
  seo_description: string | null;
  combo_id: string | null;
  active: boolean;
  sort: number;
  /** In the order the shop arranged them. */
  productIds: string[];
};

type Snapshot = { readStartedAt: number; rows: any[]; collections: SavedCollection[] };

let memory: { at: number; snapshot: Snapshot } | null = null;
let loading: Promise<Snapshot> | null = null;

/**
 * Every product that is not archived, newest first, as raw database rows —
 * including pieces with no photo yet, which the shop sees and customers do not
 * (see isVisible). `defer` lets the save to R2 finish after the answer has gone.
 */
export async function catalogueRows(env: Env, defer: (p: Promise<unknown>) => void): Promise<any[]> {
  return (await catalogueSnapshot(env, defer)).rows;
}

export async function catalogueSnapshot(env: Env, defer: (p: Promise<unknown>) => void): Promise<Snapshot> {
  if (memory && Date.now() - memory.at < MEMORY_MS) return memory.snapshot;
  // Requests arriving together on one instance share one load.
  loading ??= load(env, defer).finally(() => {
    loading = null;
  });
  return loading;
}

/** A piece customers can see: it has a photo. Imported pieces wait for theirs. */
export const isVisible = (row: any) => typeof row?.image === 'string' && row.image.trim() !== '';

async function load(env: Env, defer: (p: Promise<unknown>) => void): Promise<Snapshot> {
  const bucket = env.IMAGES;
  if (bucket) {
    try {
      const [saved, changed] = await Promise.all([bucket.get(SNAPSHOT_KEY), bucket.get(CHANGED_KEY)]);
      if (saved) {
        const snapshot = (await saved.json()) as Snapshot;
        const changedAt = changed ? Number(await changed.text()) || 0 : 0;
        const fresh = Date.now() - snapshot.readStartedAt < MAX_AGE_MS;
        if (fresh && snapshot.readStartedAt > changedAt && Array.isArray(snapshot.rows)) {
          snapshot.collections ??= [];
          memory = { at: Date.now(), snapshot };
          return snapshot;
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
  const snapshot: Snapshot = { readStartedAt, rows, collections: await readCollections(env) };
  memory = { at: Date.now(), snapshot };
  if (bucket) {
    defer(
      bucket
        .put(SNAPSHOT_KEY, JSON.stringify(snapshot), { httpMetadata: { contentType: 'application/json' } })
        .catch((err: unknown) => console.error('catalogue snapshot not saved', err))
    );
  }
  return snapshot;
}

async function readCollections(env: Env): Promise<SavedCollection[]> {
  const db = getDb(env);
  const { data, error } = await db.from('collections').select('*').order('sort').order('name');
  // Before migration 025 there are no collections: the shop still sells.
  if (error) {
    console.error('collections unreadable', error.message);
    return [];
  }
  const links = await fetchAll<any>((from, to) =>
    db
      .from('collection_products')
      .select('collection_id, product_id, position')
      .order('collection_id')
      .order('position')
      .order('product_id')
      .range(from, to)
  );
  const byCollection = new Map<string, string[]>();
  for (const l of links) {
    const list = byCollection.get(l.collection_id) ?? [];
    list.push(l.product_id);
    byCollection.set(l.collection_id, list);
  }
  return (data ?? []).map((c: any) => ({ ...c, productIds: byCollection.get(c.id) ?? [] }));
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
