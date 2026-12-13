import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Pin, PinOff, Trash2, Search, Star, Check, Ban, ExternalLink } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { apiJson } from '../api';
import { StoreReview } from '../types';

const SITE = 'https://www.alkaif.in';

/** "14 October 2026, 4:56 pm" — what the shop asked to see beside each review. */
const when = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(d);
};

const Stars: React.FC<{ rating: number }> = ({ rating }) => (
  <span className="inline-flex items-center gap-0.5" title={`${rating} of 5`}>
    {[1, 2, 3, 4, 5].map(n => (
      <Star
        key={n}
        className={`w-3.5 h-3.5 ${n <= rating ? 'fill-[#B8860B] text-[#B8860B]' : 'text-[#D8D2C4]'}`}
        strokeWidth={1.6}
      />
    ))}
  </span>
);

type View = 'pending' | 'approved' | 'rejected' | 'all';
const STATUS_TONE: Record<StoreReview['status'], string> = {
  pending: 'text-amber-800 border-amber-500/30 bg-amber-50',
  approved: 'text-emerald-800 border-emerald-500/30 bg-emerald-50',
  rejected: 'text-red-800 border-red-500/30 bg-red-50',
};

/**
 * The shop's reviews page (alkaif.in/reviews). A new review is seen only by
 * its writer and here until it is approved; then everyone sees it.
 */
export const ReviewsPage: React.FC = () => {
  const [reviews, setReviews] = useState<StoreReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [view, setView] = useState<View>('pending');
  const [busy, setBusy] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);

  const load = async () => {
    try {
      setReviews(await apiJson<StoreReview[]>('/api/admin/store-reviews'));
    } catch (err: any) {
      toast.error(err?.message || 'Could not load the reviews');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, rejected: 0, all: reviews.length };
    for (const r of reviews) c[r.status]++;
    return c;
  }, [reviews]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter(r => {
      if (view !== 'all' && r.status !== view) return false;
      return !q || `${r.authorName} ${r.title ?? ''} ${r.body}`.toLowerCase().includes(q);
    });
  }, [reviews, search, view]);

  const average = useMemo(() => {
    const shown = reviews.filter(r => r.status === 'approved');
    if (!shown.length) return null;
    return Math.round((shown.reduce((n, r) => n + r.rating, 0) / shown.length) * 10) / 10;
  }, [reviews]);

  const patch = async (review: StoreReview, body: Partial<StoreReview>, done: string) => {
    setBusy(review.id);
    try {
      const saved = await apiJson<StoreReview>(`/api/admin/store-reviews/${review.id}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      setReviews(prev => prev.map(r => (r.id === review.id ? { ...r, ...saved, photos: r.photos } : r)));
      toast.success(done);
    } catch (err: any) {
      toast.error(err?.message || 'Could not save');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (review: StoreReview) => {
    if (!window.confirm(`Delete ${review.authorName}'s review and its photos? This cannot be undone.`)) return;
    setBusy(review.id);
    try {
      await apiJson(`/api/store-reviews/${review.id}`, { method: 'DELETE' });
      setReviews(prev => prev.filter(r => r.id !== review.id));
      toast.success('Review deleted');
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete');
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-3 text-[#6B7280] text-sm">
        <Loader2 className="w-4 h-4 animate-spin text-[#B8860B]" />
        Loading…
      </div>
    );
  }

  const button = 'p-2 border border-[#EAE5D9] rounded-xs disabled:opacity-40 transition-colors duration-150';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl text-gold-gradient uppercase">Reviews</h1>
          <p className="text-[11px] text-[#6B7280] mt-1">
            {counts.approved} live
            {average !== null && ` · ${average} stars on average`}
            {' · '}new reviews wait here until you approve them ·{' '}
            <a href={`${SITE}/reviews`} target="_blank" rel="noreferrer" className="text-[#996515] hover:underline inline-flex items-center gap-1">
              alkaif.in/reviews <ExternalLink className="w-3 h-3" />
            </a>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#B8860B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search name or words"
              className="bg-[#FBF9F5] border border-[#EAE5D9] text-[#18181B] text-xs p-2.5 pl-9 rounded-xs w-56 focus:border-[#B8860B] focus:outline-none"
            />
          </div>
          {(['pending', 'approved', 'rejected', 'all'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setView(tab)}
              className={`px-3 py-2 text-[10px] uppercase tracking-wider rounded-xs border ${
                view === tab
                  ? 'border-[#B8860B] bg-[#B8860B]/10 text-[#996515]'
                  : 'border-[#EAE5D9] text-[#6B7280] hover:border-[#B8860B]/50'
              }`}
            >
              {tab} ({counts[tab]})
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="p-10 text-center border border-[#EAE5D9] rounded-xs text-[#6B7280] text-sm">
          {reviews.length === 0 ? 'No customer has written a review yet.' : view === 'pending' ? 'Nothing waiting for approval.' : 'Nothing matches that.'}
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map(review => (
            <div key={review.id} className="p-4 bg-white border border-[#EAE5D9] rounded-xs">
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars rating={review.rating} />
                    <span className="text-[#18181B] text-sm font-medium">{review.authorName}</span>
                    <span className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 border rounded-xs ${STATUS_TONE[review.status]}`}>
                      {review.status === 'pending' ? 'Waiting' : review.status}
                    </span>
                    {review.pinned && (
                      <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#B8860B]">
                        <Pin className="w-3 h-3" /> Pinned
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">{when(review.createdAt)}</p>
                  {review.title && <p className="mt-2 text-sm font-medium text-[#18181B]">{review.title}</p>}
                  <p className="mt-1 text-sm text-[#18181B] whitespace-pre-line">{review.body}</p>
                  {review.photos.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {review.photos.map(p => (
                        <button key={p.url} onClick={() => setPhoto(p.url)} className="block">
                          <img
                            src={p.url.replace('/image/upload/', '/image/upload/c_fill,w_160,h_160,q_auto,f_auto/')}
                            alt=""
                            loading="lazy"
                            className="w-20 h-20 object-cover rounded-xs border border-[#EAE5D9] hover:border-[#B8860B]"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {review.status !== 'approved' && (
                    <button
                      disabled={busy === review.id}
                      onClick={() => patch(review, { status: 'approved' }, 'Approved — now live on the website')}
                      title="Approve: show on the website"
                      className={`${button} text-emerald-700 hover:border-emerald-500`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {review.status !== 'rejected' && (
                    <button
                      disabled={busy === review.id}
                      onClick={() => patch(review, { status: 'rejected' }, review.status === 'approved' ? 'Taken off the website' : 'Rejected')}
                      title={review.status === 'approved' ? 'Take off the website' : 'Reject'}
                      className={`${button} text-[#996515] hover:border-[#B8860B]`}
                    >
                      <Ban className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {review.status === 'approved' && (
                    <button
                      disabled={busy === review.id}
                      onClick={() => patch(review, { pinned: !review.pinned }, review.pinned ? 'Unpinned' : 'Pinned to the top')}
                      title={review.pinned ? 'Stop showing this first' : 'Show this first'}
                      className={`${button} text-[#996515] hover:border-[#B8860B]`}
                    >
                      {review.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  <button
                    disabled={busy === review.id}
                    onClick={() => remove(review)}
                    title="Delete permanently, with its photos"
                    className={`${button} text-red-700 hover:border-red-500`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {photo && (
        <button onClick={() => setPhoto(null)} className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-6" aria-label="Close photo">
          <img src={photo} alt="" className="max-w-full max-h-full rounded-xs" />
        </button>
      )}
    </div>
  );
};
