import { NextResponse } from "next/server";
import { API_BASE } from "@/lib/api";
import { getSessionToken } from "@/lib/session";

/**
 * One review photo, passed on to the API, which checks it and stores it on
 * Cloudinary. The browser has already shrunk it; the API refuses anything over
 * 3 MB or that is not a JPG, PNG or WebP.
 */
export async function POST(request: Request) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: "Please sign in first" }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return NextResponse.json({ error: "Choose a photo" }, { status: 400 });
  if (file.size > 3 * 1024 * 1024) return NextResponse.json({ error: "Each photo must be under 3 MB" }, { status: 400 });

  const out = new FormData();
  out.append("file", file);
  try {
    const upstream = await fetch(`${API_BASE}/api/store-reviews/photos`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: out,
      cache: "no-store"
    });
    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json({ error: "Could not upload the photo. Please try again." }, { status: 502 });
  }
}
