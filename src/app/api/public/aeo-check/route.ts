import { NextResponse } from "next/server";
import { engineBaseUrl, secretHeaders, sharedSecret } from "@/lib/visibility/engineService";

/**
 * Free AI-presence check behind the Floatic landing hero (/landing/floatic). No login.
 * The engine service enforces 3 fresh checks per IP per week and caches each domain for a week,
 * so this route only validates input and forwards the visitor's IP.
 */
export const maxDuration = 120;

function clientIp(request: Request): string {
  return (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || request.headers.get("x-real-ip") || "";
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const productName = String(body.productName ?? "").trim();
  const website = String(body.website ?? "").trim();
  if (productName.length < 2 || productName.length > 80) {
    return NextResponse.json({ error: "Enter your product name." }, { status: 422 });
  }
  if (website.length < 3 || website.length > 2048 || !/[a-z0-9-]\.[a-z]{2,}/i.test(website)) {
    return NextResponse.json({ error: "Enter your website, e.g. yourproduct.com." }, { status: 422 });
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (sharedSecret()) Object.assign(headers, secretHeaders(sharedSecret()));
  let res: Response;
  try {
    res = await fetch(`${engineBaseUrl()}/public/aeo-presence`, {
      method: "POST",
      headers,
      body: JSON.stringify({ productName, website, clientIp: clientIp(request).slice(0, 64) }),
      signal: AbortSignal.timeout(110_000),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "The AI presence check is unavailable right now. Please try again shortly." }, { status: 503 });
  }

  const data = await res.json().catch(() => ({}));
  if (res.ok) return NextResponse.json({ result: data });
  const message = typeof data?.detail === "string" ? data.detail : null;
  if (res.status === 429 || res.status === 422) {
    const out = NextResponse.json({ error: message ?? "Please check your details and try again." }, { status: res.status });
    const retry = res.headers.get("retry-after");
    if (retry) out.headers.set("Retry-After", retry);
    return out;
  }
  return NextResponse.json({ error: "We couldn’t complete this AI presence check. Please try again." }, { status: 502 });
}
