/**
 * Reads every row of a query, a page at a time.
 *
 * Supabase answers at most 1,000 rows per request and drops the rest without
 * an error. The catalogue is at 835 pieces; the day it passed 1,000, the
 * newest pieces would have vanished from the shop, and orders and customers
 * from the admin panel, with nothing to say so.
 *
 * `page(from, to)` must return the same query each time with `.range(from, to)`
 * applied, and a stable order (created_at plus id), or rows can repeat or be
 * skipped between pages.
 */
export const PAGE_SIZE = 1000;

export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
}
