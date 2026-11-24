/** Per-chat summaries (after 10 min idle) and periodic digests across chats. */
import { prisma } from "@/lib/prisma";
import { enginePost } from "@/lib/visibility/engineService";

export const IDLE_MINUTES = 10;

type Summary = {
  summary: string; intent: string; questionsAsked: string[]; objections: string[]; competitorsMentioned: string[];
  productsOfInterest: string[]; sentiment: string; unanswered: string[]; nextStep: string;
};

export async function summarizeSession(sessionId: string) {
  const s = await prisma.askAiSession.findUnique({
    where: { id: sessionId },
    include: { messages: { orderBy: { createdAt: "asc" } }, site: { select: { name: true } } },
  });
  if (!s || s.optedOut || !s.messages.some((m) => m.role === "VISITOR")) return null;
  const sum = await enginePost<Summary>("/chat/summarize", {
    brandName: s.site.name, signals: s.signals ?? [],
    transcript: s.messages.map((m) => ({ role: m.role, engine: m.engine, text: m.text })),
  }, 90_000);
  const updated = await prisma.askAiSession.update({
    where: { id: s.id },
    data: {
      summary: sum.summary || null, summaryJson: sum as object, summarizedAt: new Date(), topics: sum.questionsAsked.slice(0, 10),
      objections: sum.objections, competitorsMentioned: [...new Set([...s.competitorsMentioned, ...sum.competitorsMentioned])].slice(0, 20),
      sentiment: sum.sentiment, unanswered: [...new Set([...s.unanswered, ...sum.unanswered])].slice(0, 20), nextStep: sum.nextStep || null,
      endedAt: s.endedAt ?? (Date.now() - s.lastActivityAt.getTime() > IDLE_MINUTES * 60_000 ? s.lastActivityAt : null),
    },
  });
  if (s.leadId && sum.summary) {
    await prisma.lead.update({ where: { id: s.leadId }, data: { notes: `Ask AI chat: ${sum.summary}\nNext step: ${sum.nextStep}`.slice(0, 4000) } }).catch(() => null);
  }
  return updated;
}

/** Summarise chats idle for 10+ minutes that changed since their last summary. */
export async function summarizeIdleSessions(limit = 50) {
  const cutoff = new Date(Date.now() - IDLE_MINUTES * 60_000);
  const sessions = await prisma.askAiSession.findMany({
    where: { optedOut: false, lastActivityAt: { lt: cutoff }, visitorTurns: { gt: 0 } },
    select: { id: true, summarizedAt: true, lastActivityAt: true },
    orderBy: { lastActivityAt: "desc" },
    take: 500,
  });
  const due = sessions.filter((s) => !s.summarizedAt || s.summarizedAt < s.lastActivityAt).slice(0, limit);
  let done = 0;
  for (const s of due) {
    try {
      if (await summarizeSession(s.id)) done++;
    } catch (e) {
      console.error("[ask-ai] summarize failed", s.id, e);
    }
  }
  return { due: due.length, done };
}

export async function buildDigest(siteId: string, days = 7) {
  const periodEnd = new Date();
  const periodStart = new Date(periodEnd.getTime() - days * 86400_000);
  const site = await prisma.site.findUniqueOrThrow({ where: { id: siteId } });
  const sessions = await prisma.askAiSession.findMany({
    where: { siteId, optedOut: false, startedAt: { gte: periodStart } },
    select: { summary: true, topics: true, objections: true, competitorsMentioned: true, unanswered: true, stage: true, messages: { where: { role: "VISITOR" }, select: { text: true }, take: 6 } },
  });
  const hotLeads = sessions.filter((s) => s.stage === "HOT" || s.stage === "QUALIFIED").length;
  if (!sessions.length) return null;
  const d = await enginePost<{ clusters: unknown[]; objections: unknown[]; competitors: unknown[]; unanswered: unknown[]; text: string }>("/chat/digest", {
    brandName: site.name, period: `${periodStart.toISOString().slice(0, 10)} → ${periodEnd.toISOString().slice(0, 10)}`, hotLeads,
    sessions: sessions.map((s) => ({ summary: s.summary, questions: s.messages.map((m) => m.text), objections: s.objections, competitors: s.competitorsMentioned, unanswered: s.unanswered })),
  }, 120_000);
  return prisma.chatDigest.create({
    data: {
      siteId, periodStart, periodEnd, chats: sessions.length, hotLeads, clusters: d.clusters as object, objections: d.objections as object,
      competitors: d.competitors as object, unanswered: d.unanswered as object, text: d.text || `${sessions.length} chats, ${hotLeads} hot leads.`,
    },
  });
}
