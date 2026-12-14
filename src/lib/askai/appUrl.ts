/**
 * The public address of this Floatic app, used in install snippets and plugin downloads so customer sites
 * load the widget from the app the owner actually signed up on.
 *
 * Candidates, in order: www.floatic.si, the configured addresses (NEXT_PUBLIC_APP_PRODUCTION_URL, then
 * NEXT_PUBLIC_APP_URL), then the immortel.vercel.app fallback. Each is used only when it actually serves the
 * widget, so a domain that stops serving is never baked into snippets and plugin downloads. If none responds,
 * the address this request came in on is used.
 */
import { FALLBACK_APP_URL, PRIMARY_APP_URL } from "@/lib/appDomain";

function clean(url: string | undefined | null): string {
  return (url || "").trim().replace(/\/$/, "");
}

/** Synchronous best guess with no network check — prefer resolveWidgetAppUrl. */
export function widgetAppUrl(requestOrigin?: string): string {
  return clean(PRIMARY_APP_URL || requestOrigin);
}

type Probe = { origin: string | null; at: number };
const probes = new Map<string, Probe>();
const OK_TTL = 10 * 60_000;
const FAIL_TTL = 60_000;
const TIMEOUT_MS = 2500;

/**
 * Where `${url}/widget/ask-ai.js` is really served from (after redirects), or null when it isn't. The final
 * origin matters: the widget calls its API on the origin of its own script, and cross-origin POSTs don't
 * survive a redirect.
 */
async function servingOrigin(url: string): Promise<string | null> {
  const hit = probes.get(url);
  if (hit && Date.now() - hit.at < (hit.origin ? OK_TTL : FAIL_TTL)) return hit.origin;
  let origin: string | null = null;
  try {
    const res = await fetch(`${url}/widget/ask-ai.js`, { redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok && /javascript/.test(res.headers.get("content-type") || "")) origin = new URL(res.url || url).origin;
    await res.body?.cancel().catch(() => {});
  } catch {
    origin = null;
  }
  probes.set(url, { origin, at: Date.now() });
  return origin;
}

export async function resolveWidgetAppUrl(requestOrigin?: string | null): Promise<string> {
  const configured = [PRIMARY_APP_URL, process.env.NEXT_PUBLIC_APP_PRODUCTION_URL, process.env.NEXT_PUBLIC_APP_URL, FALLBACK_APP_URL]
    .map(clean)
    .filter((u) => /^https?:\/\//.test(u));
  const self = clean(requestOrigin);
  for (const url of [...new Set(configured)]) {
    if (url === self) return url; // that's us — no need to probe
    const origin = await servingOrigin(url);
    if (origin) return origin;
    console.warn(`[askai] ${url} does not serve /widget/ask-ai.js — not using it in install snippets`);
  }
  return self || configured[0] || "";
}

/** Origin of the current request in a server component / route (honours the proxy's forwarded host). */
export function originFromHeaders(h: Headers): string | null {
  const host = h.get("x-forwarded-host") || h.get("host");
  if (!host) return null;
  const proto = h.get("x-forwarded-proto") || (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
}
