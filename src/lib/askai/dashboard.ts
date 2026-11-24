/** Read models for the Ask AI Conversations dashboard. */
import { prisma } from "@/lib/prisma";
import { wilson } from "@/lib/visibility/metrics";

export async function conversationsDashboard(companyId: string, days = 7) {
  const since = new Date(Date.now() - days * 86400_000);
  const sites = await prisma.site.findMany({ where: { companyId }, select: { id: true, name: true, status: true, lastSeenAt: true } });
  const siteIds = sites.map((s) => s.id);
  if (!siteIds.length) return null;
  const count = (type: string) => prisma.visitorEvent.count({ where: { siteId: { in: siteIds }, type, at: { gte: since } } });
  const [views, clicks, answerViews, formOffered, formOpened, formSubmitted, sessions, digest, chatAnswers] = await Promise.all([
    count("footer_view"), count("footer_click"), count("answer_view"),
    prisma.askAiMessage.count({ where: { brandKind: "form_offer", createdAt: { gte: since }, session: { siteId: { in: siteIds } } } }),
    count("form_opened"), count("form_submitted"),
    prisma.askAiSession.findMany({
      where: { siteId: { in: siteIds }, startedAt: { gte: since } },
      orderBy: [{ score: { sort: "desc", nulls: "last" } }, { startedAt: "desc" }],
      select: { id: true, pageUrl: true, country: true, startedAt: true, score: true, stage: true, summary: true, optedOut: true, leadId: true, visitorTurns: true, unanswered: true, competitorsMentioned: true, objections: true },
      take: 300,
    }),
    prisma.chatDigest.findFirst({ where: { siteId: { in: siteIds } }, orderBy: { createdAt: "desc" } }),
    prisma.promptExecution.findMany({
      where: { companyId, origin: "VISITOR_CHAT", status: "OK", executedAt: { gte: since } },
      select: { brandMentioned: true, citations: { where: { context: "competitor" }, select: { mentionedName: true } } },
    }),
  ]);
  const chats = sessions.filter((s) => s.visitorTurns > 0 || s.summary).length || sessions.length;
  const contacts = sessions.filter((s) => s.leadId).length;
  const hot = sessions.filter((s) => s.stage === "HOT" || s.stage === "QUALIFIED").length;
  const tally = (arr: string[]) => [...arr.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const named = chatAnswers.filter((a) => a.brandMentioned).length;
  const rivalCounts = tally(chatAnswers.flatMap((a) => [...new Set(a.citations.map((c) => c.mentionedName))]));
  const dropoff = await prisma.visitorEvent.findMany({ where: { siteId: { in: siteIds }, type: "field_dropoff", at: { gte: since } }, select: { data: true } });
  return {
    sites, days,
    funnel: { views, clicks, answerViews, chats, formOpened, contacts, hot },
    forms: { offered: formOffered, opened: formOpened, submitted: formSubmitted, dropoff: tally(dropoff.map((d) => String((d.data as { field?: string })?.field ?? "?"))).slice(0, 3) },
    sessions,
    unanswered: tally(sessions.flatMap((s) => s.unanswered)).slice(0, 8),
    competitors: tally(sessions.flatMap((s) => s.competitorsMentioned)).slice(0, 8),
    objections: tally(sessions.flatMap((s) => s.objections)).slice(0, 8),
    engineInChats: {
      n: chatAnswers.length, named, rate: chatAnswers.length ? named / chatAnswers.length : null, range: wilson(named, chatAnswers.length),
      rivals: rivalCounts.slice(0, 3).map(([name, c]) => ({ name, rate: c / Math.max(1, chatAnswers.length) })),
    },
    digest,
  };
}
