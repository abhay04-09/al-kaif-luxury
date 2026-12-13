import { NextResponse } from "next/server";
import { API_BASE } from "@/lib/api";
import { getSessionToken } from "@/lib/session";


const unreachable = () =>
  NextResponse.json({ error: "Could not reach the maison. Please try again." }, { status: 502 });

/**
 * The signed-in customer's own reviews that are not live yet, so they can see
 * theirs waiting. The session is an httpOnly cookie, so it is read here.
 */
export async function GET() {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ signedIn: false, mine: [] });
  try {
    const upstream = await fetch(`${API_BASE}/api/store-reviews`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store"
    });
    if (upstream.status === 401) return NextResponse.json({ signedIn: false, mine: [] });
    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(
      { signedIn: true, mine: data.mine ?? [], photosEnabled: data.photosEnabled ?? false },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch {
    return unreachable();
  }
}

/** Writing a review. Whether it may be written is settled by the API. */
export async function POST(request: Request) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: "Please sign in to write a review" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  try {
    const upstream = await fetch(`${API_BASE}/api/store-reviews`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        rating: body?.rating,
        title: body?.title,
        body: body?.body,
        authorName: body?.authorName,
        photos: body?.photos
      }),
      cache: "no-store"
    });
    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return unreachable();
  }
}

