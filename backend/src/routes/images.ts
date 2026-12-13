import { Hono } from 'hono';
import { requireAdmin } from '../lib/auth';
import type { AppEnv } from '../lib/http';
import { CACHE_PREFIX } from '../lib/catalogue-snapshot';

const app = new Hono<AppEnv>();

// ---------------------------------------------------------------- images (R2)

app.post('/api/uploads', requireAdmin, async c => {
  const form = await c.req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return c.json({ error: 'Attach an image as the "file" field' }, 400);
  if (file.size > 8 * 1024 * 1024) return c.json({ error: 'Image must be under 8 MB' }, 400);

  // The browser's own content-type is a claim, not evidence: an SVG announced
  // as a PNG is a script served from our domain. The first bytes are read
  // instead, and only formats that cannot carry script are accepted.
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImageType(bytes);
  if (!sniffed) {
    return c.json(
      { error: 'That file is not a JPEG, PNG, WebP or GIF image' },
      400
    );
  }

  const key = `products/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${sniffed.ext}`;
  await c.env.IMAGES.put(key, bytes, {
    httpMetadata: { contentType: sniffed.mime },
  });

  const url = new URL(c.req.url);
  return c.json({ key, url: `${url.origin}/api/images/${key}` }, 201);
});

/**
 * Stores one smaller copy of an existing photograph.
 *
 * Confined to the variant prefix: nothing here can overwrite an original, or
 * write anywhere else in the bucket. The bytes are sniffed exactly as an
 * upload is, so this cannot become a way to serve a document from our domain.
 */
app.put('/api/images/variant/:width/*', requireAdmin, async c => {
  const width = Number(c.req.param('width'));
  if (!VARIANT_WIDTHS.includes(width as (typeof VARIANT_WIDTHS)[number])) {
    return c.json({ error: `Width must be one of ${VARIANT_WIDTHS.join(', ')}` }, 400);
  }

  const key = c.req.path.replace(`/api/images/variant/${width}/`, '');
  if (!key || key.startsWith('v/') || key.includes('..')) {
    return c.json({ error: 'Bad image key' }, 400);
  }

  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length === 0) return c.json({ error: 'Empty body' }, 400);
  if (bytes.length > 8 * 1024 * 1024) return c.json({ error: 'Too large' }, 400);

  const sniffed = sniffImageType(bytes);
  if (!sniffed) return c.json({ error: 'Not an image' }, 400);

  await c.env.IMAGES.put(variantKey(width, key), bytes, {
    httpMetadata: { contentType: sniffed.mime },
  });
  return c.json({ key: variantKey(width, key), bytes: bytes.length }, 201);
});

/**
 * Identifies an image by its first bytes.
 *
 * Deliberately excludes SVG, which is a document that can run script, and
 * would be stored on our own origin if a file claiming to be a PNG were taken
 * at its word.
 */
function sniffImageType(bytes: Uint8Array): { mime: string; ext: string } | null {
  const starts = (...sig: number[]) => sig.every((byte, i) => bytes[i] === byte);

  if (starts(0xff, 0xd8, 0xff)) return { mime: 'image/jpeg', ext: 'jpg' };
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))
    return { mime: 'image/png', ext: 'png' };
  if (starts(0x47, 0x49, 0x46, 0x38)) return { mime: 'image/gif', ext: 'gif' };
  // RIFF....WEBP
  if (
    starts(0x52, 0x49, 0x46, 0x46) &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

/**
 * The widths the shop keeps a smaller copy at.
 *
 * Vercel used to resize every photograph on the way out, and its optimiser now
 * answers 402 on this account — so the catalogue went dark in the sizes it had
 * not already cached. The copies are made once, in advance, and kept in R2
 * beside the original: no allowance to spend, no library to run per request,
 * and nothing that can stop working because a plan ran out.
 */
export const VARIANT_WIDTHS = [320, 640, 1080] as const;

/** Where a smaller copy lives. The original is never written over. */
export function variantKey(width: number, key: string): string {
  return `v/${width}/${key}`;
}

/** The smallest kept width that still covers what was asked for. */
function widthFor(requested: number | null): number | null {
  if (!requested || !Number.isFinite(requested)) return null;
  return VARIANT_WIDTHS.find(w => w >= requested) ?? null;
}

app.get('/api/images/*', async c => {
  const key = c.req.path.replace('/api/images/', '');
  // The bucket also holds the saved catalogue (raw database rows): not a picture.
  if (key.startsWith(CACHE_PREFIX)) return c.json({ error: 'Image not found' }, 404);

  // A smaller copy when one is asked for and exists; the original otherwise,
  // so a photograph never fails to appear merely because it has no variant.
  const wanted = widthFor(Number(c.req.query('w')) || null);
  const variant = wanted ? await c.env.IMAGES.get(variantKey(wanted, key)) : null;
  const object = variant ?? (await c.env.IMAGES.get(key));
  if (!object) return c.json({ error: 'Image not found' }, 404);

  // A year is right for a photograph that will never change under its key, and
  // wrong for a size that simply has not been made yet: cached immutably, the
  // full-size fallback would be served in its place for that year. Five
  // minutes, until the smaller copy exists.
  const servedFallback = wanted !== null && !variant;
  return new Response(object.body as ReadableStream, {
    headers: {
      'Content-Type': object.httpMetadata?.contentType ?? 'image/jpeg',
      // Never let a browser decide these bytes are something more interesting.
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': servedFallback
        ? 'public, max-age=300'
        : 'public, max-age=31536000, immutable',
      etag: object.httpEtag,
    },
  });
});


export default app;
