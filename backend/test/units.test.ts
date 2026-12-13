import { describe, expect, it, vi } from 'vitest';
import { canonicalPhone, e164, samePhone } from '../src/lib/phone';
import { totalsOf, gstRateFor, taxInside } from '../src/lib/pricing';
import { toSnapshot, fromSnapshot } from '../src/lib/orders';
import { fetchAll, PAGE_SIZE } from '../src/lib/fetch-all';
import { clearCatalogue, readCatalogue, storeCatalogue } from '../src/lib/catalogue-cache';

describe('phone numbers', () => {
  it('treats every Indian form of a number as the same number', () => {
    for (const typed of ['8347016843', '08347016843', '+91 83470 16843', '918347016843', '+918347016843']) {
      expect(canonicalPhone(typed)).toBe('918347016843');
    }
    expect(e164('83470 16843')).toBe('+918347016843');
  });

  it('no longer matches a foreign number that shares the last ten digits', () => {
    expect(samePhone('+18347016843', '+918347016843')).toBe(false);
    expect(samePhone('8347016843', '+918347016843')).toBe(true);
  });

  it('refuses things that are not numbers', () => {
    expect(canonicalPhone('')).toBeNull();
    expect(canonicalPhone('12345')).toBeNull();
    expect(samePhone(null, null)).toBe(false);
  });
});

describe('GST', () => {
  it('is 3% inside a jewellery price and 18% inside a perfume price', () => {
    expect(gstRateFor('jewellery')).toBe(0.03);
    expect(gstRateFor('perfumes')).toBe(0.18);
    expect(taxInside(1030, 0.03)).toBe(30);
    expect(taxInside(1180, 0.18)).toBe(180);
  });

  it('taxes each line at its own rate, and the client pays the shelf price', () => {
    const totals = totalsOf([
      { product: { priceINR: 515, priceUSD: 6, category: 'jewellery' }, quantity: 2 },
      { product: { priceINR: 1180, priceUSD: 14, category: 'perfumes' }, quantity: 1 },
    ]);
    expect(totals.totalINR).toBe(2210);
    expect(totals.taxINR).toBe(30 + 180);
    expect(totals.subtotalINR).toBe(2210 - 210);
    expect(totals.totalUSD).toBe(26);
  });
});

describe('the parked basket', () => {
  const priced = {
    lines: [
      {
        product: { id: 'p1', name: 'Ring', priceINR: 499, priceUSD: 6, image: 'a.jpg', category: 'jewellery', description: 'long text' },
        quantity: 1,
        selectedSize: '7',
      },
    ],
    subtotalINR: 484,
    taxINR: 15,
    totalINR: 499,
    totalUSD: 6,
  };

  it('keeps only what an order needs, and survives being stored as JSON', () => {
    const stored = JSON.parse(JSON.stringify(toSnapshot(priced as any)));
    expect(stored.lines[0].product).toEqual({
      id: 'p1', name: 'Ring', priceINR: 499, priceUSD: 6, image: 'a.jpg', category: 'jewellery',
    });
    expect(fromSnapshot(stored)?.totalINR).toBe(499);
  });

  it('rejects an empty or broken snapshot so the old re-pricing is used', () => {
    expect(fromSnapshot(null)).toBeNull();
    expect(fromSnapshot({ lines: [] })).toBeNull();
    expect(fromSnapshot({ lines: [{}], subtotalINR: 'x', taxINR: 1, totalINR: 1 })).toBeNull();
  });
});

describe('reading past 1,000 rows', () => {
  it('keeps asking until a page comes back short', async () => {
    const all = Array.from({ length: 2345 }, (_, i) => i);
    const page = vi.fn(async (from: number, to: number) => ({ data: all.slice(from, to + 1), error: null }));
    const rows = await fetchAll(page);
    expect(rows).toHaveLength(2345);
    expect(page).toHaveBeenCalledTimes(3);
    expect(page.mock.calls[1]).toEqual([PAGE_SIZE, 2 * PAGE_SIZE - 1]);
  });

  it('raises a database error instead of returning half a list', async () => {
    await expect(fetchAll(async () => ({ data: null, error: { message: 'boom' } }))).rejects.toThrow('boom');
  });
});

describe('catalogue cache', () => {
  it('serves a stored copy until cleared or stale', () => {
    vi.useFakeTimers();
    storeCatalogue('?view=card', '[1]');
    expect(readCatalogue('?view=card')).toBe('[1]');
    vi.advanceTimersByTime(31_000);
    expect(readCatalogue('?view=card')).toBeNull();
    storeCatalogue('?view=card', '[2]');
    clearCatalogue();
    expect(readCatalogue('?view=card')).toBeNull();
    vi.useRealTimers();
  });
});
