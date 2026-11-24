import { prisma } from "@/lib/prisma";
import { json, preflight, publicSite } from "@/lib/askai/site";
import { rateLimited, sessionForSite } from "@/lib/askai/publicGuard";
import { skipForm, submitFormStep } from "@/lib/askai/leads";

export const OPTIONS = preflight;

/**
 * Form steps. This is the ONLY path for visitor contact data; it is never forwarded to engines.
 * action: open | submit | skip
 */
export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const r = await publicSite(request, b.key);
  if (r.error) return r.error;
  const session = await sessionForSite(r.site.id, b.sessionId);
  if (!session) return json(request, { error: "Unknown session" }, { status: 404 });
  const limited = await rateLimited(request, "form", session.id, 20, 60);
  if (limited) return limited;
  const formId = String(b.formId ?? "").slice(0, 64);
  const trigger = String(b.trigger ?? "cta").slice(0, 32);
  if (b.action === "open") {
    await prisma.visitorEvent.create({ data: { siteId: r.site.id, sessionId: session.id, visitorId: session.visitorId, type: "form_opened", data: { formId, trigger } } });
    return json(request, { ok: true });
  }
  if (b.action === "skip") {
    await skipForm(session, formId, Number(b.step) || 0, trigger);
    await prisma.visitorEvent.create({ data: { siteId: r.site.id, sessionId: session.id, visitorId: session.visitorId, type: "form_skipped", data: { formId, step: b.step } } });
    return json(request, { ok: true });
  }
  const values = b.values && typeof b.values === "object" ? (b.values as Record<string, unknown>) : {};
  const res = await submitFormStep(r.site, session, { formId, step: Number(b.step) || 0, values, trigger, durationMs: Number(b.durationMs) || undefined, final: Boolean(b.final) });
  if (!res.ok) return json(request, res, { status: 422 });
  await prisma.visitorEvent.create({ data: { siteId: r.site.id, sessionId: session.id, visitorId: session.visitorId, type: res.nextStep == null ? "form_submitted" : "form_step_completed", data: { formId, step: b.step, ms: b.durationMs ?? null } } });
  return json(request, res);
}
