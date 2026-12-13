/**
 * Review photos on Cloudinary.
 *
 * The browser never sees the API secret: it sends the (already shrunk) photo to
 * this Worker, which checks its size and type and uploads it with a signed
 * request. Cloudinary is told to keep it at most 1600 px and to compress it.
 */
import type { Env } from '../env';

const FOLDER = 'alkaif-reviews';
/** Stored at most this size, compressed by Cloudinary. */
const INCOMING = 'c_limit,w_1600,h_1600/q_auto:good';

export function isCloudinaryConfigured(env: Env): boolean {
  return Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
}

async function sha1Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Cloudinary's signature: the parameters sorted, joined with &, then the secret. */
export async function signParams(params: Record<string, string>, secret: string): Promise<string> {
  const joined = Object.keys(params)
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join('&');
  return sha1Hex(joined + secret);
}

export async function uploadReviewPhoto(env: Env, file: Blob): Promise<{ url: string; publicId: string }> {
  const params = { folder: FOLDER, timestamp: String(Math.floor(Date.now() / 1000)), transformation: INCOMING };
  const form = new FormData();
  form.append('file', file);
  for (const [k, v] of Object.entries(params)) form.append(k, v);
  form.append('api_key', env.CLOUDINARY_API_KEY);
  form.append('signature', await signParams(params, env.CLOUDINARY_API_SECRET));

  const res = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`, {
    method: 'POST',
    body: form,
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.secure_url) {
    throw new Error(`Cloudinary upload failed: ${data?.error?.message ?? res.status}`);
  }
  return { url: data.secure_url, publicId: data.public_id };
}

export async function deleteReviewPhoto(env: Env, publicId: string): Promise<void> {
  if (!isCloudinaryConfigured(env) || !publicId) return;
  const params = { public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)) };
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.append(k, v);
  form.append('api_key', env.CLOUDINARY_API_KEY);
  form.append('signature', await signParams(params, env.CLOUDINARY_API_SECRET));
  const res = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/destroy`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) console.error(`Cloudinary delete of ${publicId} failed: ${res.status}`);
}

/** Only photos this shop uploaded to its own Cloudinary folder are accepted in a review. */
export function isOurPhoto(env: Env, url: unknown, publicId: unknown): boolean {
  const u = String(url ?? '');
  const id = String(publicId ?? '');
  return (
    u.startsWith(`https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/image/upload/`) &&
    id.startsWith(`${FOLDER}/`) &&
    u.includes(id)
  );
}
