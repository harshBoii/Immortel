import { prisma } from "@/lib/prisma";
import { json, needsOptIn, preflight, publicSite, requestCountry } from "@/lib/askai/site";
import { clientIpHash, isBot, rateLimited } from "@/lib/askai/publicGuard";
import { allow, dayKey } from "@/lib/askai/counters";

export const OPTIONS = preflight;

export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const r = await publicSite(request, b.key);
  if (r.error) return r.error;
  if (isBot(request)) return json(request, { error: "bots are not served" }, { status: 403 });
  const site = r.site;
  const visitorId = typeof b.visitorId === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(b.visitorId) ? b.visitorId : null;
  if (!visitorId) return json(request, { error: "visitorId required" }, { status: 400 });
  const limited = await rateLimited(request, "session-ip", clientIpHash(request), 30, 3600);
  if (limited) return limited;
  if (!(await allow(`chats:${site.id}:${visitorId}:${dayKey()}`, site.maxChatsPerDay, 86400))) {
    return json(request, { error: "Daily chat limit reached for this visitor", code: "chat_limit" }, { status: 429 });
  }
  const country = requestCountry(request);
  const optInRequired = needsOptIn(site, country);
  const question = typeof b.questionId === "string"
    ? await prisma.prompt.findFirst({ where: { id: b.questionId, companyId: site.companyId, isFooter: true }, select: { id: true } })
    : null;
  const optedOut = Boolean(b.optedOut) || (optInRequired && !b.optedIn);
  const returning = await prisma.askAiSession.count({ where: { siteId: site.id, visitorId } });
  const session = await prisma.askAiSession.create({
    data: {
      siteId: site.id, companyId: site.companyId, visitorId, pageUrl: String(b.pageUrl ?? "").slice(0, 1000), referrer: b.referrer ? String(b.referrer).slice(0, 1000) : null,
      locale: typeof b.locale === "string" ? b.locale.slice(0, 16) : null, country, questionPromptId: question?.id ?? null, optedOut,
      intentFlags: returning ? { returnVisit: true } : undefined,
    },
  });
  await prisma.consentChoice.create({
    data: { sessionId: session.id, choice: optedOut ? "OPTED_OUT" : optInRequired ? "OPTED_IN" : "DEFAULT_ON", noticeVersion: site.noticeVersion, pageUrl: session.pageUrl },
  });
  return json(request, { sessionId: session.id, optedOut, optInRequired });
}
