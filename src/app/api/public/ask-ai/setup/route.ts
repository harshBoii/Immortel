import { prisma } from "@/lib/prisma";
import { invalidateSite, json, preflight, siteByKey } from "@/lib/askai/site";

export const OPTIONS = preflight;

/** Setup mode: the widget, opened with ?floatic_setup=<token> (or the legacy ?immortel_setup=) on the owner's site, reports detected theme + placement. */
export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const site = await siteByKey(b.key);
  if (!site || !b.token || site.setupToken !== b.token) return json(request, { error: "Invalid setup token" }, { status: 403 });
  const versions = ((site.themeVersions as Array<Record<string, unknown>>) ?? []).slice(-9);
  const t = (b.theme ?? {}) as Record<string, unknown>;
  const pick = (k: string, max = 120) => (typeof t[k] === "string" ? String(t[k]).slice(0, max) : undefined);
  versions.push({
    status: "proposed", detectedAt: new Date().toISOString(), pageUrl: String(b.pageUrl ?? "").slice(0, 500),
    fontFamily: pick("fontFamily", 200), text: pick("text"), background: pick("background"), muted: pick("muted"), accent: pick("accent"),
    border: pick("border"), radius: typeof t.radius === "number" ? Math.max(0, Math.min(32, t.radius)) : undefined, scheme: pick("scheme"),
  });
  const updated = await prisma.site.update({
    where: { id: site.id },
    data: { themeVersions: versions as object[], placement: (b.placement ?? site.placement) as object, lastSeenAt: new Date(), lastSeenUrl: String(b.pageUrl ?? "").slice(0, 1000) || null },
  });
  invalidateSite(updated.siteKey);
  return json(request, { ok: true, version: versions.length - 1 });
}
