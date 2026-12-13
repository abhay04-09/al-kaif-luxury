/**
 * What creating and editing a product needs beyond the row itself: a web
 * address of its own, a SKU nobody else has, and its collections.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { cleanSlug } from './db';
import { CartError } from './http';

/** An address no other piece has: `wanted`, or `wanted-2`, `wanted-3`... */
export async function uniqueSlug(db: SupabaseClient, wanted: string, ownId?: string): Promise<string> {
  const base = cleanSlug(wanted) || 'piece';
  const candidates = [base, ...Array.from({ length: 30 }, (_, i) => `${base}-${i + 2}`)];
  const { data, error } = await db.from('products').select('id, slug').in('slug', candidates);
  if (error) throw new Error(error.message);
  const taken = new Set((data ?? []).filter((r: any) => r.id !== ownId).map((r: any) => r.slug));
  const free = candidates.find(c => !taken.has(c));
  return free ?? `${base}-${Date.now().toString(36)}`;
}

/** Throws when another piece already uses this SKU (case and spaces ignored). */
export async function assertSkuFree(db: SupabaseClient, sku: unknown, ownId?: string): Promise<void> {
  const code = String(sku ?? '').trim();
  if (!code) return;
  const { data, error } = await db.from('products').select('id, sku').ilike('sku', code);
  if (error) throw new Error(error.message);
  const clash = (data ?? []).find(
    (r: any) => r.id !== ownId && String(r.sku ?? '').trim().toUpperCase() === code.toUpperCase()
  );
  if (clash) throw new CartError(`SKU ${code} is already used by another product`);
}

/**
 * Puts a piece in exactly these collections. A collection it newly joins gets
 * it at the end; ones it stays in keep its place.
 */
export async function setProductCollections(db: SupabaseClient, productId: string, ids: unknown): Promise<void> {
  if (!Array.isArray(ids)) return;
  const wanted = [...new Set(ids.map(x => cleanSlug(x)).filter(Boolean))];
  const { data: current, error } = await db
    .from('collection_products')
    .select('collection_id')
    .eq('product_id', productId);
  if (error) throw new Error(error.message);
  const have = new Set((current ?? []).map((r: any) => r.collection_id));

  const drop = [...have].filter(id => !wanted.includes(id));
  if (drop.length > 0) {
    const { error: delErr } = await db
      .from('collection_products')
      .delete()
      .eq('product_id', productId)
      .in('collection_id', drop);
    if (delErr) throw new Error(delErr.message);
  }
  const add = wanted.filter(id => !have.has(id));
  if (add.length > 0) {
    const { error: insErr } = await db
      .from('collection_products')
      .insert(add.map(collection_id => ({ collection_id, product_id: productId, position: 1_000_000 })));
    if (insErr) {
      if (insErr.code === '23503') throw new CartError('One of the chosen collections no longer exists');
      throw new Error(insErr.message);
    }
  }
}
