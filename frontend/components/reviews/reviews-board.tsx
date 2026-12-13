"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera, Loader2, Star, Trash2, X } from "lucide-react";

export type PublicReview = {
  id: string;
  authorName: string;
  rating: number;
  title: string | null;
  body: string;
  photos: { url: string }[];
  status: "pending" | "approved" | "rejected";
  pinned: boolean;
  createdAt: string;
  mine?: boolean;
};

const MAX_PHOTOS = 4;
const PER_PAGE = 12;

/** A Cloudinary photo at the size it is shown, so a phone never downloads the original. */
const sized = (url: string, width: number) =>
  url.includes("/image/upload/")
    ? url.replace("/image/upload/", `/image/upload/c_limit,w_${width},q_auto,f_auto/`)
    : url;

const date = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

function StarRow({ rating, size = "h-4 w-4" }: { rating: number; size?: string }) {
  return (
    <span aria-label={`${rating} out of 5 stars`} className="inline-flex gap-0.5" role="img">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          aria-hidden="true"
          className={`${size} ${n <= Math.round(rating) ? "fill-brand-gold text-brand-gold" : "text-brand-border"}`}
          key={n}
          strokeWidth={1.6}
        />
      ))}
    </span>
  );
}

/**
 * A photo made small enough to send: at most 1600 px on its longer side, as a
 * JPEG. A phone photo of 4–8 MB becomes a few hundred KB, which uploads fast on
 * a weak connection and stays inside the server's 3 MB limit.
 */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), "image/jpeg", 0.82));
}

function ReviewCard({
  review,
  onOpen,
  onDelete
}: {
  review: PublicReview;
  onOpen: (url: string) => void;
  onDelete?: () => void;
}) {
  return (
    <article className="border border-brand-border bg-white p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <StarRow rating={review.rating} />
        <span className="text-sm font-bold text-brand-text">{review.authorName}</span>
        <span className="text-xs text-brand-muted">{date(review.createdAt)}</span>
        {review.status !== "approved" ? (
          <span className="border border-amber-500/40 bg-amber-50 px-2 py-0.5 text-[0.65rem] uppercase tracking-wider text-amber-800">
            {review.status === "pending" ? "Waiting for approval · only you can see this" : "Not published"}
          </span>
        ) : null}
      </div>
      {review.title ? <h3 className="mt-3 font-serif text-lg font-bold text-brand-text">{review.title}</h3> : null}
      <p className="mt-2 whitespace-pre-line text-sm leading-6 text-brand-text">{review.body}</p>
      {review.photos.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {review.photos.map((photo) => (
            <button
              aria-label="See photo"
              className="block overflow-hidden border border-brand-border"
              key={photo.url}
              onClick={() => onOpen(photo.url)}
              type="button"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary sizes it; no optimiser needed */}
              <img alt="" className="h-24 w-24 object-cover" loading="lazy" src={sized(photo.url, 240)} />
            </button>
          ))}
        </div>
      ) : null}
      {onDelete ? (
        <button
          className="mt-4 inline-flex items-center gap-1 text-xs text-brand-muted hover:text-red-700"
          onClick={onDelete}
          type="button"
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete my review
        </button>
      ) : null}
    </article>
  );
}

export function ReviewsBoard({
  initial,
  count,
  average,
  photosEnabled
}: {
  initial: PublicReview[];
  count: number;
  average: number | null;
  photosEnabled: boolean;
}) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [mine, setMine] = useState<PublicReview[]>([]);
  const [shown, setShown] = useState(PER_PAGE);
  const [photo, setPhoto] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [name, setName] = useState("");
  const [photos, setPhotos] = useState<{ url: string; publicId: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thanks, setThanks] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/store-reviews", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        setSignedIn(Boolean(data.signedIn));
        setMine(data.mine ?? []);
      })
      .catch(() => setSignedIn(false));
  }, []);

  useEffect(() => {
    if (!photo) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setPhoto(null);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [photo]);

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    setError(null);
    setUploading(true);
    try {
      for (const file of Array.from(files).slice(0, MAX_PHOTOS - photos.length)) {
        if (!file.type.startsWith("image/")) continue;
        const form = new FormData();
        form.append("file", new File([await shrink(file)], "photo.jpg", { type: "image/jpeg" }));
        const res = await fetch("/api/store-reviews/photos", { method: "POST", body: form });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Could not upload the photo");
        setPhotos((prev) => [...prev, { url: data.url, publicId: data.publicId }]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the photo");
    } finally {
      setUploading(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (rating < 1) return setError("Please choose a star rating");
    setSending(true);
    try {
      const res = await fetch("/api/store-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, title, body, authorName: name || undefined, photos })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not send your review");
      setMine((prev) => [data, ...prev]);
      setRating(0);
      setTitle("");
      setBody("");
      setPhotos([]);
      setThanks(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send your review");
    } finally {
      setSending(false);
    }
  };

  const remove = async (review: PublicReview) => {
    if (!window.confirm("Delete your review? This cannot be undone.")) return;
    const res = await fetch(`/api/store-reviews/${review.id}`, { method: "DELETE" });
    if (res.ok) setMine((prev) => prev.filter((r) => r.id !== review.id));
  };

  const field =
    "w-full border border-brand-border bg-white px-3 py-2.5 text-sm text-brand-text outline-none transition focus:border-brand-gold";

  return (
    <div>
      <header className="text-center">
        <h1 className="font-serif text-3xl font-bold text-brand-text sm:text-4xl">Customer Reviews</h1>
        {count > 0 && average !== null ? (
          <p className="mt-3 flex items-center justify-center gap-2 text-sm text-brand-muted">
            <StarRow rating={average} size="h-5 w-5" />
            <span className="font-bold text-brand-text">{average.toFixed(1)}</span>
            <span>from {count} {count === 1 ? "review" : "reviews"}</span>
          </p>
        ) : (
          <p className="mt-3 text-sm text-brand-muted">Be the first to tell others about your AL-KAIF jewellery.</p>
        )}
      </header>

      <section aria-labelledby="write" className="mx-auto mt-10 max-w-2xl border border-brand-border bg-brand-surface p-5 sm:p-6">
        <h2 className="font-serif text-xl font-bold text-brand-text" id="write">Write a review</h2>
        {signedIn === null ? (
          <p className="mt-3 text-sm text-brand-muted">Loading…</p>
        ) : !signedIn ? (
          <p className="mt-3 text-sm text-brand-muted">
            <Link className="font-bold text-brand-gold underline" href="/login?next=/reviews">Sign in</Link> to write a
            review. Reviews appear here once the shop has checked them.
          </p>
        ) : thanks ? (
          <div className="mt-3 text-sm text-brand-text">
            <p>Thank you! Your review will appear here once the shop has checked it. Until then only you can see it, below.</p>
            <button className="mt-3 text-brand-gold underline" onClick={() => setThanks(false)} type="button">
              Write another
            </button>
          </div>
        ) : (
          <form className="mt-4 space-y-4" onSubmit={submit}>
            <fieldset>
              <legend className="text-xs font-bold uppercase tracking-luxury text-brand-text">Your rating</legend>
              <div className="mt-2 flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    aria-label={`${n} star${n === 1 ? "" : "s"}`}
                    aria-pressed={rating === n}
                    className="p-0.5"
                    key={n}
                    onClick={() => setRating(n)}
                    type="button"
                  >
                    <Star
                      className={`h-7 w-7 transition-colors duration-150 ${n <= rating ? "fill-brand-gold text-brand-gold" : "text-brand-border"}`}
                      strokeWidth={1.6}
                    />
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-luxury text-brand-text">Title (optional)</span>
              <input className={`${field} mt-1`} maxLength={120} onChange={(e) => setTitle(e.target.value)} value={title} />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-luxury text-brand-text">Your review</span>
              <textarea
                className={`${field} mt-1`}
                maxLength={2000}
                minLength={10}
                onChange={(e) => setBody(e.target.value)}
                required
                rows={5}
                value={body}
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-luxury text-brand-text">Name to show (optional)</span>
              <input
                className={`${field} mt-1`}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your account name is used if left empty"
                value={name}
              />
            </label>

            {photosEnabled ? (
              <div>
                <span className="text-xs font-bold uppercase tracking-luxury text-brand-text">
                  Photos (up to {MAX_PHOTOS})
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {photos.map((p) => (
                    <div className="relative" key={p.publicId}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- a just-uploaded preview */}
                      <img alt="" className="h-20 w-20 border border-brand-border object-cover" src={sized(p.url, 200)} />
                      <button
                        aria-label="Remove photo"
                        className="absolute -right-2 -top-2 rounded-full bg-brand-text p-1 text-white"
                        onClick={() => setPhotos((prev) => prev.filter((x) => x.publicId !== p.publicId))}
                        type="button"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {photos.length < MAX_PHOTOS ? (
                    <button
                      className="flex h-20 w-20 flex-col items-center justify-center gap-1 border border-dashed border-brand-border text-xs text-brand-muted hover:border-brand-gold disabled:opacity-50"
                      disabled={uploading}
                      onClick={() => fileInput.current?.click()}
                      type="button"
                    >
                      {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
                      {uploading ? "Uploading" : "Add"}
                    </button>
                  ) : null}
                </div>
                <input
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  multiple
                  onChange={(e) => {
                    addPhotos(e.target.files);
                    e.target.value = "";
                  }}
                  ref={fileInput}
                  type="file"
                />
              </div>
            ) : null}

            {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
            <button
              className="inline-flex items-center gap-2 bg-brand-text px-6 py-3 text-xs font-bold uppercase tracking-luxury text-[#D4AF37] disabled:opacity-50"
              disabled={sending || uploading}
              type="submit"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Send review
            </button>
            <p className="text-xs text-brand-muted">The shop checks every review before it is shown.</p>
          </form>
        )}
      </section>

      {mine.length > 0 ? (
        <section aria-label="Your reviews waiting for approval" className="mx-auto mt-8 max-w-2xl space-y-3">
          {mine.map((review) => (
            <ReviewCard key={review.id} onDelete={() => remove(review)} onOpen={setPhoto} review={review} />
          ))}
        </section>
      ) : null}

      <section aria-label="Reviews" className="mt-12 grid gap-4 md:grid-cols-2">
        {initial.slice(0, shown).map((review) => (
          <ReviewCard key={review.id} onOpen={setPhoto} review={review} />
        ))}
      </section>
      {initial.length > shown ? (
        <div className="mt-8 text-center">
          <button
            className="border border-brand-text px-6 py-3 text-xs font-bold uppercase tracking-luxury text-brand-text hover:border-brand-gold hover:text-brand-gold"
            onClick={() => setShown((n) => n + PER_PAGE)}
            type="button"
          >
            Show more reviews
          </button>
        </div>
      ) : null}

      {photo ? (
        <div
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPhoto(null)}
          role="dialog"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary sizes it */}
          <img alt="" className="max-h-full max-w-full" src={sized(photo, 1600)} />
        </div>
      ) : null}
    </div>
  );
}
