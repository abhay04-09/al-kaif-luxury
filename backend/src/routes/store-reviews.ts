/**
 * The shop's one reviews page.
 *
 * Any signed-in customer can write a review, with up to four photos. It is seen
 * only by its writer and the owner until the owner approves it; then everyone
 * sees it. (This replaces the old reviews under each product, which are no
 * longer read; their table is left untouched.)
 */
import { Hono } from 'hono';
import { getDb } from '../lib/db';
import { currentUser, optionalAuth, requireAdmin, requireAuth } from '../lib/auth';
import type { AppEnv } from '../lib/http';
import { CartError, TOO_MANY, withinRate } from '../lib/http';
import { deleteReviewPhoto, isCloudinaryConfigured, isOurPhoto, uploadReviewPhoto } from '../lib/cloudinary';

const app = new Hono<AppEnv>();

const MAX_PHOTOS = 4;
const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

type Photo = { url: string; publicId: string };

function toReview(r: any, viewerId: string | null, isAdmin: boolean) {
  return {
    id: r.id,
    authorName: r.author_name,
    rating: r.rating,
    title: r.title ?? null,
    body: r.body,
    photos: (Array.isArray(r.photos) ? r.photos : []).map((p: Photo) => ({ url: p.url })),
    status: r.status,
    pinned: r.pinned === true,
    createdAt: r.created_at,
    mine: viewerId !== null && r.user_id === viewerId,
    ...(isAdmin ? { userId: r.user_id } : {}),
  };
}

/** Approved reviews for everyone; the caller's own ones too, whatever their state. */
app.get('/api/store-reviews', optionalAuth, async c => {
  const user = currentUser(c);
  const db = getDb(c.env);
  const { data, error } = await db
    .from('store_reviews')
    .select('*')
    .eq('status', 'approved')
    .order('pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  let mine: any[] = [];
  if (user) {
    const { data: own } = await db
      .from('store_reviews')
      .select('*')
      .eq('user_id', user.sub)
      .neq('status', 'approved')
      .order('created_at', { ascending: false });
    mine = own ?? [];
  }
  const approved = data ?? [];
  const average = approved.length ? approved.reduce((n, r) => n + r.rating, 0) / approved.length : null;
  return c.json(
    {
      count: approved.length,
      average: average === null ? null : Math.round(average * 10) / 10,
      reviews: approved.map(r => toReview(r, user?.sub ?? null, false)),
      mine: mine.map(r => toReview(r, user?.sub ?? null, false)),
      photosEnabled: isCloudinaryConfigured(c.env),
    },
    200,
    { 'Cache-Control': user ? 'private, no-store' : 'public, max-age=60' }
  );
});

/** One photo, before the review is sent. Returns where it is kept. */
app.post('/api/store-reviews/photos', requireAuth, async c => {
  const user = currentUser(c)!;
  if (!isCloudinaryConfigured(c.env)) return c.json({ error: 'Photo upload is not set up yet' }, 503);
  if (!(await withinRate(c, `review-photo:${user.sub}`, 20, 24 * 60 * 60))) return c.json({ error: TOO_MANY }, 429);

  const form = await c.req.formData().catch(() => null);
  const file = form?.get('file');
  if (!file || typeof file === 'string') throw new CartError('Choose a photo');
  if (!PHOTO_TYPES.includes(file.type)) throw new CartError('Photos must be JPG, PNG or WebP');
  if (file.size > MAX_PHOTO_BYTES) throw new CartError('Each photo must be under 3 MB');

  const saved = await uploadReviewPhoto(c.env, file);
  return c.json(saved, 201);
});

app.post('/api/store-reviews', requireAuth, async c => {
  const user = currentUser(c)!;
  if (!(await withinRate(c, `review:${user.sub}`, 3, 24 * 60 * 60))) {
    return c.json({ error: 'You can post up to 3 reviews a day' }, 429);
  }
  const body = await c.req.json<any>().catch(() => ({}));
  const rating = Math.round(Number(body.rating));
  if (!(rating >= 1 && rating <= 5)) throw new CartError('Choose a rating from 1 to 5 stars');
  const text = String(body.body ?? '').trim();
  if (text.length < 10) throw new CartError('Please write at least a few words (10 characters)');
  if (text.length > 2000) throw new CartError('Please keep the review under 2,000 characters');
  const title = String(body.title ?? '').trim().slice(0, 120) || null;

  const photos: Photo[] = (Array.isArray(body.photos) ? body.photos : []).slice(0, MAX_PHOTOS + 1);
  if (photos.length > MAX_PHOTOS) throw new CartError(`Add at most ${MAX_PHOTOS} photos`);
  for (const p of photos) {
    if (!isOurPhoto(c.env, p?.url, p?.publicId)) throw new CartError('One of the photos was not uploaded here. Please add it again.');
  }

  const db = getDb(c.env);
  const { data: account } = await db.from('users').select('name').eq('id', user.sub).maybeSingle();
  const authorName = String(body.authorName ?? account?.name ?? 'Customer').trim().slice(0, 60) || 'Customer';

  const { data, error } = await db
    .from('store_reviews')
    .insert({
      id: `rv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      user_id: user.sub,
      author_name: authorName,
      rating,
      title,
      body: text,
      photos: photos.map(p => ({ url: String(p.url), publicId: String(p.publicId) })),
      status: 'pending',
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return c.json(toReview(data, user.sub, false), 201);
});

/** The writer or the owner can delete a review; its photos go with it. */
app.delete('/api/store-reviews/:id', requireAuth, async c => {
  const user = currentUser(c)!;
  const db = getDb(c.env);
  const { data: row } = await db.from('store_reviews').select('*').eq('id', c.req.param('id')).maybeSingle();
  if (!row) return c.json({ error: 'Review not found' }, 404);
  if (row.user_id !== user.sub && user.role !== 'admin') return c.json({ error: 'Not your review' }, 403);
  const { error } = await db.from('store_reviews').delete().eq('id', row.id);
  if (error) throw new Error(error.message);
  for (const p of Array.isArray(row.photos) ? row.photos : []) await deleteReviewPhoto(c.env, p?.publicId);
  return c.json({ id: row.id });
});

// ---------------------------------------------------------------- the owner

app.get('/api/admin/store-reviews', requireAdmin, async c => {
  const status = c.req.query('status');
  let query = getDb(c.env).from('store_reviews').select('*').order('created_at', { ascending: false }).limit(1000);
  if (status === 'pending' || status === 'approved' || status === 'rejected') query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return c.json(
    (data ?? []).map(r => ({
      ...toReview(r, null, true),
      photos: (Array.isArray(r.photos) ? r.photos : []).map((p: Photo) => ({ url: p.url })),
    }))
  );
});

/** Approve, reject or pin. */
app.put('/api/admin/store-reviews/:id', requireAdmin, async c => {
  const body = await c.req.json<any>().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  if (body.status !== undefined) {
    if (!['pending', 'approved', 'rejected'].includes(body.status)) throw new CartError('Unknown review status');
    patch.status = body.status;
    patch.decided_at = body.status === 'pending' ? null : new Date().toISOString();
  }
  if (body.pinned !== undefined) patch.pinned = body.pinned === true;
  if (Object.keys(patch).length === 0) throw new CartError('Nothing to change');
  const { data, error } = await getDb(c.env)
    .from('store_reviews')
    .update(patch)
    .eq('id', c.req.param('id'))
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return c.json({ error: 'Review not found' }, 404);
  return c.json(toReview(data, null, true));
});

export default app;
