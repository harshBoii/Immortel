/** Read models for the AI Visibility dashboard (server components call these directly). */
import { prisma } from "@/lib/prisma";
import { availableEngines } from "./engineService";
import { loadSubjects } from "./subjects";
import { ENGINE_LABEL, WINDOW_DAYS, dataLevel, type Engine } from "./metrics";
import { pickReadableAudit, presentAudit } from "@/lib/crawler/present";

export type MetricRow = Awaited<ReturnType<typeof latestMetrics>>["rows"][number];

/** Latest computed metric set (one batch's worth), with the batch it came from. */
export async function latestMetrics(companyId: string) {
  const last = await prisma.visibilityMetric.findFirst({ where: { companyId }, orderBy: { computedAt: "desc" }, select: { computedAt: true, runBatchId: true } });
  if (!last) return { rows: [], batch: null, computedAt: null };
  const rows = await prisma.visibilityMetric.findMany({
    where: { companyId, computedAt: { gte: new Date(last.computedAt.getTime() - 60_000) }, ...(last.runBatchId ? { runBatchId: last.runBatchId } : {}) },
    orderBy: [{ isSelf: "desc" }, { mentionRate: "desc" }],
  });
  const batch = last.runBatchId ? await prisma.runBatch.findUnique({ where: { id: last.runBatchId } }) : null;
  return { rows, batch, computedAt: last.computedAt };
}

export async function overview(companyId: string) {
  const [{ rows, batch }, prevBatch, prompts, running, fixes, wrongFacts, crawler, engines, askAi, methodVersion] = await Promise.all([
    latestMetrics(companyId),
    prisma.runBatch.findMany({ where: { companyId, status: "DONE" }, orderBy: { createdAt: "desc" }, take: 2, select: { id: true } }),
    prisma.prompt.count({ where: { companyId, isActive: true } }),
    prisma.runBatch.findFirst({ where: { companyId, status: "RUNNING" }, orderBy: { createdAt: "desc" } }),
    prisma.fix.findMany({ where: { companyId, status: { in: ["DRAFT", "IN_REVIEW", "APPROVED"] } }, orderBy: { priority: "desc" }, take: 5, select: { id: true, title: true, type: true, priority: true, status: true } }),
    prisma.answerClaim.groupBy({ by: ["factKey"], where: { companyId, verdict: { in: ["CONTRADICTS", "OUTDATED"] }, createdAt: { gte: new Date(Date.now() - WINDOW_DAYS * 86400_000) } }, _count: true }),
    readableCrawlerFails(companyId),
    availableEngines(),
    askAiWeek(companyId),
    prisma.methodChange.findFirst({ orderBy: { formulaVersion: "desc" } }),
  ]);
  const openFixes = await prisma.fix.count({ where: { companyId, status: { in: ["DRAFT", "IN_REVIEW", "APPROVED"] } } });
  const prevRows = prevBatch[1] ? await prisma.visibilityMetric.findMany({ where: { companyId, runBatchId: prevBatch[1].id } }) : [];
  return { rows, prevRows, batch, prompts, running, fixes, openFixes, wrongFacts: wrongFacts.length, crawler, engines, askAi, methodVersion };
}

async function askAiWeek(companyId: string) {
  const since = new Date(Date.now() - 7 * 86400_000);
  const sites = await prisma.site.findMany({ where: { companyId }, select: { id: true } });
  if (!sites.length) return null;
  const siteIds = sites.map((s) => s.id);
  const [views, chats, contacts, hot] = await Promise.all([
    prisma.visitorEvent.count({ where: { siteId: { in: siteIds }, type: "footer_view", at: { gte: since } } }),
    prisma.askAiSession.count({ where: { siteId: { in: siteIds }, startedAt: { gte: since } } }),
    prisma.askAiSession.count({ where: { siteId: { in: siteIds }, startedAt: { gte: since }, leadId: { not: null } } }),
    prisma.askAiSession.count({ where: { siteId: { in: siteIds }, startedAt: { gte: since }, stage: { in: ["HOT", "QUALIFIED"] } } }),
  ]);
  return { views, chats, contacts, hot };
}

/** Weekly trend for the brand (all engines + per engine) with annotations. */
export async function trend(companyId: string) {
  const [metrics, annotations, methods] = await Promise.all([
    prisma.visibilityMetric.findMany({
      where: { companyId, isSelf: true }, orderBy: { computedAt: "asc" },
      select: { computedAt: true, engine: true, mentionRate: true, rangeLow: true, rangeHigh: true, n: true, formulaVersion: true },
    }),
    prisma.annotation.findMany({ where: { companyId }, orderBy: { at: "asc" } }),
    prisma.methodChange.findMany({ orderBy: { at: "asc" } }),
  ]);
  return { metrics, annotations, methods };
}

/** Prompt × engine matrix from scheduled answers in the window. */
export async function answersMatrix(companyId: string) {
  const since = new Date(Date.now() - WINDOW_DAYS * 86400_000);
  const [prompts, execs, subjects] = await Promise.all([
    prisma.prompt.findMany({ where: { companyId, isActive: true }, select: { id: true, query: true, isFooter: true, promptSet: { select: { name: true } } }, orderBy: [{ isFooter: "desc" }, { createdAt: "asc" }] }),
    prisma.promptExecution.findMany({
      where: { companyId, origin: "SCHEDULED", runBatchId: { not: null }, executedAt: { gte: since } },
      select: { promptId: true, engine: true, status: true, brandMentioned: true, runBatchId: true, citations: { where: { context: "self" }, select: { rank: true } }, _count: { select: { sources: true } } },
    }),
    loadSubjects(companyId),
  ]);
  const engines = [...new Set(execs.map((e) => e.engine).filter(Boolean))].sort() as Engine[];
  const cells = new Map<string, { runs: number; named: number; ranks: number[]; sources: number; agree: number }>();
  const perBatch = new Map<string, boolean[]>();
  for (const e of execs) {
    if (e.status !== "OK" || !e.engine) continue;
    const key = `${e.promptId}|${e.engine}`;
    const c = cells.get(key) ?? { runs: 0, named: 0, ranks: [], sources: 0, agree: 0 };
    c.runs++;
    if (e.brandMentioned) c.named++;
    for (const r of e.citations) if (r.rank != null) c.ranks.push(r.rank);
    c.sources += e._count.sources;
    cells.set(key, c);
    const bk = `${key}|${e.runBatchId}`;
    perBatch.set(bk, [...(perBatch.get(bk) ?? []), Boolean(e.brandMentioned)]);
  }
  const consistency = new Map<string, number[]>();
  for (const [bk, arr] of perBatch) {
    if (arr.length < 2) continue;
    const key = bk.split("|").slice(0, 2).join("|");
    const yes = arr.filter(Boolean).length;
    consistency.set(key, [...(consistency.get(key) ?? []), Math.max(yes, arr.length - yes) / arr.length]);
  }
  return {
    engines,
    selfName: subjects[0]?.name ?? "",
    rows: prompts.map((p) => ({
      id: p.id, query: p.query, isFooter: p.isFooter, set: p.promptSet?.name ?? null,
      cells: Object.fromEntries(engines.map((e) => {
        const c = cells.get(`${p.id}|${e}`);
        const cons = consistency.get(`${p.id}|${e}`);
        return [e, c ? {
          runs: c.runs, named: c.named, bestRank: c.ranks.length ? Math.min(...c.ranks) : null,
          avgSources: Math.round((c.sources / c.runs) * 10) / 10,
          consistency: cons?.length ? cons.reduce((s, v) => s + v, 0) / cons.length : null,
        } : null];
      })),
    })),
  };
}

/** All samples for one prompt × engine (the evidence drawer). */
export async function answerSamples(companyId: string, promptId: string, engine?: string, origin = "SCHEDULED") {
  return prisma.promptExecution.findMany({
    where: { companyId, promptId, ...(engine ? { engine: engine as Engine } : {}), origin: origin as never },
    orderBy: { executedAt: "desc" },
    take: 12,
    select: {
      id: true, engine: true, model: true, response: true, executedAt: true, sampleIndex: true, webSearch: true, status: true,
      brandMentioned: true, ownCited: true, costUsd: true, runBatchId: true,
      sources: { orderBy: { position: "asc" }, select: { url: true, domain: true, title: true, isOwn: true, competitorName: true, position: true } },
      citations: { select: { mentionedName: true, rank: true, context: true } },
      claims: { select: { factKey: true, statedValue: true, quote: true, verdict: true, likelySourceUrl: true } },
      prompt: { select: { query: true } },
    },
  });
}

export async function competitorGrid(companyId: string) {
  const { rows, batch } = await latestMetrics(companyId);
  const engines = [...new Set(rows.map((r) => r.engine).filter(Boolean))] as Engine[];
  const subjects = [...new Set(rows.map((r) => r.subjectName))];
  return { rows, engines, subjects, batch };
}

export async function accuracy(companyId: string) {
  const since = new Date(Date.now() - WINDOW_DAYS * 86400_000);
  const [facts, claims] = await Promise.all([
    prisma.brandFact.findMany({ where: { companyId }, orderBy: [{ key: "asc" }, { validFrom: "desc" }] }),
    prisma.answerClaim.findMany({
      where: { companyId, createdAt: { gte: since } },
      select: { id: true, factKey: true, statedValue: true, quote: true, verdict: true, likelySourceUrl: true, executionId: true, execution: { select: { engine: true, executedAt: true, origin: true } } },
    }),
  ]);
  const visitorBeliefs = await prisma.askAiMessage.findMany({
    where: { brandKind: "fact_note", session: { companyId }, createdAt: { gte: since } },
    select: { text: true, meta: true, createdAt: true, sessionId: true },
    take: 50,
  });
  return { facts, claims, visitorBeliefs };
}

export function engineLabel(e: string | null) {
  return e ? ENGINE_LABEL[e as Engine] ?? e : "All engines";
}

export { dataLevel };

/** GPTBot pages that fail in the check the crawler page shows (never a rate-limited, inconclusive check). */
async function readableCrawlerFails(companyId: string) {
  const audits = await prisma.crawlerAudit.findMany({
    where: { companyId, status: "DONE" }, orderBy: { createdAt: "desc" }, take: 5,
    include: { pages: { where: { bot: "GPTBot" }, select: { url: true, readableRatio: true, verdict: true, httpStatus: true, issues: true, blockedBy: true, renderedChars: true, renderedExcerpt: true } } },
  });
  const { shown } = pickReadableAudit(audits);
  if (!shown) return null;
  return { pages: presentAudit(shown).pages.filter((p) => p.verdict === "FAIL").map((p) => ({ url: p.url, readableRatio: p.readableRatio })) };
}
