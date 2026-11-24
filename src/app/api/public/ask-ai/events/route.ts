import { prisma } from "@/lib/prisma";
import { json, preflight, publicSite } from "@/lib/askai/site";
import { clientIpHash, isBot, rateLimited } from "@/lib/askai/publicGuard";

export const OPTIONS = preflight;

const TYPES = new Set(["footer_view", "footer_click", "question_picked", "panel_open", "panel_close", "engine_tab", "open_in_engine", "form_offered", "field_dropoff", "widget_error", "chat_start"]);

export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const r = await publicSite(request, b.key);
  if (r.error) return r.error;
  if (isBot(request)) return json(request, { ok: true, ignored: "bot" });
  const limited = await rateLimited(request, "events", clientIpHash(request), 120, 60);
  if (limited) return limited;
  const events = (Array.isArray(b.events) ? b.events : []).slice(0, 30).filter((e: { type?: string }) => e && TYPES.has(String(e.type)));
  if (events.length) {
    await prisma.visitorEvent.createMany({
      data: events.map((e: { type: string; sessionId?: string; visitorId?: string; data?: unknown }) => ({
        siteId: r.site.id, sessionId: typeof e.sessionId === "string" ? e.sessionId.slice(0, 40) : null,
        visitorId: typeof e.visitorId === "string" ? e.visitorId.slice(0, 64) : null, type: e.type, data: (e.data ?? undefined) as object | undefined,
      })),
    });
    if (events.some((e: { type: string }) => e.type === "footer_view") && (!r.site.lastSeenAt || Date.now() - r.site.lastSeenAt.getTime() > 600_000)) {
      await prisma.site.update({ where: { id: r.site.id }, data: { lastSeenAt: new Date(), lastSeenUrl: String(b.pageUrl ?? "").slice(0, 1000) || null } });
    }
  }
  return json(request, { ok: true, accepted: events.length });
}
