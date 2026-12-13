import { NextResponse } from "next/server";
import { API_BASE } from "@/lib/api";
import { getSessionToken } from "@/lib/session";

/**
 * Delivery and coupon for the bag, priced by the Worker. Passed through here
 * so the signed-in client's session goes with it: a coupon limited per
 * customer can only be checked against who is asking.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const token = await getSessionToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const upstream = await fetch(`${API_BASE}/api/shipping/quote`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        items: body.items,
        pincode: body.pincode,
        paymentMethod: body.paymentMethod,
        couponCode: body.couponCode
      }),
      cache: "no-store"
    });
    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json({ error: "Could not reach the maison. Please try again." }, { status: 502 });
  }
}
