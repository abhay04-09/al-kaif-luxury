import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { reviewsTag } from "@/lib/product-service";
import { API_BASE } from "@/lib/api";
import { getSessionToken } from "@/lib/session";

/**
 * Writing a review, with the client's own session attached.
 *
 * The session lives in an httpOnly cookie the browser cannot read, so the
 * request comes back through the server to be signed. Whether this client may
 * write this review is settled by the API, not here.
 */
export async function POST(request: Request) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json(
      { error: "Please sign in to write a review" },
      { status: 401 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const productId = String(body?.productId ?? "");
  if (!productId) {
    return NextResponse.json({ error: "Which piece?" }, { status: 400 });
  }

  try {
    const upstream = await fetch(
      `${API_BASE}/api/products/${encodeURIComponent(productId)}/reviews`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ rating: body?.rating, body: body?.body }),
        cache: "no-store"
      }
    );
    const data = await upstream.json().catch(() => ({}));
    if (upstream.ok) {
      // Product pages are cached, and the writer reloads to see their review.
      // The reviews are fetched afresh on the next request (expire 0: never
      // served stale), and every product page is rebuilt as it is next opened —
      // the page's address is not known here, only the piece's id.
      revalidateTag(reviewsTag(productId), { expire: 0 });
      revalidatePath("/products/[slug]", "page");
    }
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json(
      { error: "Could not reach the maison. Please try again." },
      { status: 502 }
    );
  }
}
