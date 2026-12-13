/**
 * A short-lived copy of the public catalogue, kept in the Worker's memory.
 *
 * Every page of the shop asked Supabase for all 835 pieces, every time: about
 * 1.2 MB, about two seconds. The answer only changes when the shop edits
 * something, so each Worker instance keeps it for a few seconds and serves it
 * from memory. Any change made through the API (a POST, PUT or DELETE)
 * empties it at once on that instance; others catch up within the TTL.
 *
 * (The Cache API is not used: it does nothing on *.workers.dev addresses.)
 */
const TTL_MS = 30_000;
const MAX_ENTRIES = 50;

const entries = new Map<string, { at: number; body: string }>();

export function readCatalogue(key: string): string | null {
  const hit = entries.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > TTL_MS) {
    entries.delete(key);
    return null;
  }
  return hit.body;
}

export function storeCatalogue(key: string, body: string): void {
  if (entries.size >= MAX_ENTRIES) entries.clear();
  entries.set(key, { at: Date.now(), body });
}

export function clearCatalogue(): void {
  entries.clear();
}
