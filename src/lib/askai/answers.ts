/**
 * Footer-question answers for the widget. Stale-while-revalidate: the latest real engine answer is
 * returned straight away (labelled with its date when older than the site's cacheHours), and an
 * out-of-date one is refreshed in the background after the response, within the daily budget, so the
 * next visitor gets the new answer. If that refresh fails (engine down, non-OK answer, budget spent)
 * nothing is written, so the last saved answer keeps being served. Only a question with no answer at
 * all waits for a live call. Answers are never edited. Default cacheHours is 168 (a week).
 */
import { after } from "next/server";
import type { Site } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enginePost, type AnswerAnalysis, type EngineAnswer } from "@/lib/visibility/engineService";
import { loadSubjects } from "@/lib/visibility/subjects";
import { ENGINE_LABEL, WINDOW_DAYS, type Engine } from "@/lib/visibility/metrics";
import { dayKey, incrCounter } from "./counters";

export type AnswerCard = {
  engine: Engine;
  label: string;
  model: string | null;
  status: "OK" | "UNAVAILABLE" | "ERROR";
  text: string;
  sources: Array<{ url: string; title: string; domain: string }>;
  generatedAt: string | null;
  cached: boolean;
  stale: boolean;
  stats: { named: number; runs: number };
  openUrl: string | null;
  executionId: string | null;
};

export function openInEngineUrl(engine: Engine, q: string): string | null {
  const e = encodeURIComponent(q);
  switch (engine) {
    case "CHATGPT": return `https://chatgpt.com/?q=${e}`;
    case "PERPLEXITY": return `https://www.perplexity.ai/search?q=${e}`;
    case "CLAUDE": return `https://claude.ai/new?q=${e}`;
    case "GEMINI": return `https://gemini.google.com/app`;
    default: return null;
  }
}

async function budgetAllows(site: Site, calls = 1): Promise<boolean> {
  const n = await incrCounter(`budget:${site.id}:${dayKey()}`, 86400 * 2, calls);
  return n <= site.dailyCallBudget;
}

export async function engineBudgetRemaining(site: Site, calls: number) {
  return budgetAllows(site, calls);
}

function card(engine: Engine, exec: {
  id: string; model: string; response: string; executedAt: Date; status: string | null;
  sources: Array<{ url: string; title: string | null; domain: string }>;
} | null, opts: { cached: boolean; stale: boolean; stats: { named: number; runs: number }; question: string }): AnswerCard {
  return {
    engine, label: ENGINE_LABEL[engine], model: exec?.model ?? null,
    status: exec ? (exec.status === "OK" ? "OK" : "ERROR") : "UNAVAILABLE",
    text: exec?.response ?? "",
    sources: (exec?.sources ?? []).slice(0, 6).map((s) => ({ url: s.url, title: s.title ?? s.domain, domain: s.domain })),
    generatedAt: exec?.executedAt.toISOString() ?? null, cached: opts.cached, stale: opts.stale, stats: opts.stats,
    openUrl: openInEngineUrl(engine, opts.question), executionId: exec?.id ?? null,
  };
}

export async function footerAnswers(site: Site, promptId: string): Promise<{ question: string; cards: AnswerCard[] }> {
  const prompt = await prisma.prompt.findFirst({
    where: { id: promptId, companyId: site.companyId, isFooter: true },
    select: { id: true, query: true, versions: { orderBy: { version: "desc" }, take: 1, select: { id: true, text: true } } },
  });
  if (!prompt) throw new Error("Unknown question");
  const question = prompt.versions[0]?.text ?? prompt.query;
  const since = new Date(Date.now() - WINDOW_DAYS * 86400_000);
  const freshAfter = new Date(Date.now() - site.cacheHours * 3600_000);

  const cards = await Promise.all(site.engines.map(async (engine) => {
    const [latest, runs, named] = await Promise.all([
      prisma.promptExecution.findFirst({
        where: { promptId: prompt.id, engine, status: "OK", origin: { in: ["SCHEDULED", "WIDGET_FRESH"] } },
        orderBy: { executedAt: "desc" },
        select: { id: true, model: true, response: true, executedAt: true, status: true, sources: { select: { url: true, title: true, domain: true }, orderBy: { position: "asc" } } },
      }),
      prisma.promptExecution.count({ where: { promptId: prompt.id, engine, origin: "SCHEDULED", runBatchId: { not: null }, status: "OK", executedAt: { gte: since } } }),
      prisma.promptExecution.count({ where: { promptId: prompt.id, engine, origin: "SCHEDULED", runBatchId: { not: null }, status: "OK", executedAt: { gte: since }, brandMentioned: true } }),
    ]);
    const stats = { named, runs };
    if (latest && latest.executedAt >= freshAfter) return card(engine, latest, { cached: true, stale: false, stats, question });
    if (latest) {
      // Never make a visitor wait on the engine when there is an answer to show.
      scheduleRefresh(site, prompt.id, prompt.versions[0]?.id ?? null, engine, question);
      return card(engine, latest, { cached: true, stale: true, stats, question });
    }
    if (!(await budgetAllows(site))) return card(engine, latest, { cached: true, stale: false, stats, question });
    try {
      const fresh = await freshAnswer(site, prompt.id, prompt.versions[0]?.id ?? null, engine, question);
      if (fresh) return card(engine, fresh, { cached: false, stale: false, stats, question });
    } catch (e) {
      console.error("[ask-ai] fresh answer failed", e);
    }
    return card(engine, latest, { cached: true, stale: Boolean(latest), stats, question });
  }));
  return { question, cards };
}

/** One background refresh per question × engine per 10 minutes (shared counter, so it holds across instances). */
const REFRESH_EVERY_S = 600;
function scheduleRefresh(site: Site, promptId: string, versionId: string | null, engine: Engine, question: string) {
  after(async () => {
    try {
      const slot = Math.floor(Date.now() / (REFRESH_EVERY_S * 1000));
      if ((await incrCounter(`refresh:${promptId}:${engine}:${slot}`, REFRESH_EVERY_S * 2)) !== 1) return;
      if (!(await budgetAllows(site))) return;
      const t = Date.now();
      const fresh = await freshAnswer(site, promptId, versionId, engine, question);
      console.info(`[ask-ai] background refresh ${engine} ${promptId}: ${fresh ? "ok" : "engine returned no answer"} in ${Date.now() - t} ms`);
    } catch (e) {
      console.error(`[ask-ai] background refresh ${engine} ${promptId} failed`, e);
    }
  });
}

async function freshAnswer(site: Site, promptId: string, versionId: string | null, engine: Engine, question: string) {
  const subjects = await loadSubjects(site.companyId);
  const res = await enginePost<{ answer: EngineAnswer; analysis: AnswerAnalysis }>("/engines/answer", {
    engine, text: question, origin: "WIDGET_FRESH",
    subjects: subjects.map(({ name, aliases, domains, isSelf }) => ({ name, aliases, domains, isSelf })),
  }, 150_000);
  if (res.answer.status !== "OK") return null;
  return persistAnswer(site.companyId, promptId, versionId, res.answer, res.analysis, "WIDGET_FRESH");
}

/** Store an engine answer (widget-fresh or visitor-chat). These never count toward tracked metrics. */
export async function persistAnswer(
  companyId: string, promptId: string, versionId: string | null, a: EngineAnswer, an: AnswerAnalysis | null,
  origin: "WIDGET_FRESH" | "VISITOR_CHAT"
) {
  const subjects = await loadSubjects(companyId);
  const subjectCompany = new Map(subjects.map((s) => [s.name, s.companyId]));
  return prisma.$transaction(async (tx) => {
    const exec = await tx.promptExecution.create({
      data: {
        promptId, promptVersionId: versionId, companyId, engine: a.engine, model: a.model || a.engine, response: a.text,
        origin, settings: a.settings as object, webSearch: Boolean(a.settings?.webSearch), costUsd: a.costUsd,
        latencyMs: a.latencyMs, rawResponseKey: a.rawResponseKey, status: a.status,
        brandMentioned: an?.brandMentioned ?? null, ownCited: an?.ownCited ?? null,
      },
    });
    if (an?.citations.length) {
      await tx.answerSource.createMany({
        data: an.citations.map((c) => ({ executionId: exec.id, companyId, url: c.url.slice(0, 2000), normalizedUrl: c.normalizedUrl.slice(0, 2000), domain: c.domain.slice(0, 255), title: c.title?.slice(0, 500) || null, position: c.position, isOwn: c.isOwn, competitorName: c.competitorName })),
      });
    }
    if (an?.mentions.length) {
      await tx.citation.createMany({
        data: an.mentions.map((m) => ({ executionId: exec.id, companyId: subjectCompany.get(m.name) ?? null, mentionedName: m.name, rank: m.rank, context: m.isSelf ? "self" : "competitor", confidence: 1 })),
      });
    }
    return { ...exec, sources: an?.citations.map((c) => ({ url: c.url, title: c.title, domain: c.domain })) ?? [] };
  });
}
