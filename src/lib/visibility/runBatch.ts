/**
 * Scheduled / manual measurement runs: prompts × engines × k samples → engine service → webhook
 * → persisted answers, sources, mentions, claims → VisibilityMetric rows.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { appBaseUrl, availableEngines, enginePost, getEngineStatus, type AnswerAnalysis, type EngineAnswer } from "./engineService";
import { loadFactsForClaims, loadSubjects } from "./subjects";
import { computeAllMetrics, FORMULA_VERSION, WINDOW_DAYS, type AnswerForMetrics, type Engine } from "./metrics";

export const DEFAULT_SAMPLES = 3;
export const MAX_CALLS_PER_BATCH = Number(process.env.VISIBILITY_MAX_CALLS_PER_BATCH || 600);

/** Active prompts for a company, each with a current PromptVersion (created if missing). */
export async function loadActivePromptVersions(companyId: string) {
  const prompts = await prisma.prompt.findMany({
    where: { companyId, isActive: true },
    select: {
      id: true, query: true, currentVersion: true, promptSetId: true, isFooter: true,
      versions: { orderBy: { version: "desc" }, take: 1, select: { id: true, version: true, text: true, locale: true } },
    },
    orderBy: [{ isFooter: "desc" }, { createdAt: "asc" }],
  });
  const out: Array<{ promptId: string; versionId: string; text: string; locale: string; promptSetId: string | null }> = [];
  for (const p of prompts) {
    let v = p.versions[0];
    if (!v) {
      v = await prisma.promptVersion.create({
        data: { promptId: p.id, version: p.currentVersion || 1, text: p.query, locale: "en-IN" },
        select: { id: true, version: true, text: true, locale: true },
      });
    }
    out.push({ promptId: p.id, versionId: v.id, text: v.text, locale: v.locale, promptSetId: p.promptSetId });
  }
  return out;
}

export async function startRunBatch(
  companyId: string,
  opts: { trigger: "SCHEDULED" | "MANUAL"; engines?: Engine[]; samples?: number; promptIds?: string[] } = { trigger: "MANUAL" }
) {
  const running = await prisma.runBatch.findFirst({
    where: { companyId, status: "RUNNING", createdAt: { gt: new Date(Date.now() - 2 * 3600_000) } },
  });
  if (running) return { batch: running, alreadyRunning: true as const };

  const available = await availableEngines();
  const engines = (opts.engines?.length ? opts.engines : available).filter((e) => available.includes(e));
  if (!engines.length) throw new Error("No engines are available (check API keys in the engine service).");

  let prompts = await loadActivePromptVersions(companyId);
  if (opts.promptIds?.length) prompts = prompts.filter((p) => opts.promptIds!.includes(p.promptId));
  if (!prompts.length) throw new Error("No active prompts. Add prompts in AI Visibility → Prompts first.");

  let k = Math.max(1, Math.min(opts.samples ?? DEFAULT_SAMPLES, 5));
  // Respect the per-batch call cap: reduce prompts (footer prompts first), never silently reduce k below 2.
  const perPrompt = engines.length * k;
  if (prompts.length * perPrompt > MAX_CALLS_PER_BATCH) {
    if (k > 2 && prompts.length * engines.length * 2 <= MAX_CALLS_PER_BATCH) k = 2;
    prompts = prompts.slice(0, Math.max(1, Math.floor(MAX_CALLS_PER_BATCH / (engines.length * k))));
  }

  const status = await getEngineStatus().catch(() => []);
  const batch = await prisma.runBatch.create({
    data: {
      companyId, trigger: opts.trigger, status: "RUNNING", samplesPerPrompt: k, engines,
      plannedCalls: prompts.length * engines.length * k, formulaVersion: FORMULA_VERSION,
      engineConfig: status as unknown as Prisma.InputJsonValue,
    },
  });

  const [subjects, facts, company] = await Promise.all([
    loadSubjects(companyId),
    loadFactsForClaims(companyId),
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
  ]);
  const items = prompts.flatMap((p) =>
    engines.flatMap((e) =>
      Array.from({ length: k }, (_, i) => ({
        key: `${batch.id}:${p.versionId}:${e}:${i}`, engine: e, text: p.text, locale: p.locale, locationHint: "IN",
      }))
    )
  );
  try {
    await enginePost("/engines/run-batch", {
      batchId: batch.id,
      webhookUrl: `${appBaseUrl()}/api/receive-intel/engine-batch`,
      items,
      subjects: subjects.map(({ name, aliases, domains, isSelf }) => ({ name, aliases, domains, isSelf })),
      facts,
      brandName: subjects[0]?.name ?? company?.name ?? "",
    }, 30_000);
  } catch (e) {
    await prisma.runBatch.update({ where: { id: batch.id }, data: { status: "FAILED", error: String(e).slice(0, 500), finishedAt: new Date() } });
    throw e;
  }
  return { batch, alreadyRunning: false as const };
}

type BatchResult = { key: string; answer: EngineAnswer; analysis: AnswerAnalysis };

/** Webhook handler body: persist a chunk of results (idempotent by key). */
export async function persistBatchResults(payload: { batchId: string; results: BatchResult[]; done: boolean }) {
  const batch = await prisma.runBatch.findUnique({ where: { id: payload.batchId } });
  if (!batch) throw new Error("Unknown batch");
  const companyId = batch.companyId;
  const subjects = await loadSubjects(companyId);
  const subjectCompany = new Map(subjects.map((s) => [s.name, s.companyId]));

  let ok = 0, failed = 0, cost = 0;
  // Two round trips for the whole chunk instead of two per result.
  const versionIds = [...new Set(payload.results.map((r) => r.key.split(":")[1]))];
  const [versions, existing] = await Promise.all([
    prisma.promptVersion.findMany({ where: { id: { in: versionIds } }, select: { id: true, promptId: true } }),
    prisma.promptExecution.findMany({ where: { idempotencyKey: { in: payload.results.map((r) => r.key) } }, select: { idempotencyKey: true } }),
  ]);
  const versionBy = new Map(versions.map((v) => [v.id, v]));
  const seen = new Set(existing.map((e) => e.idempotencyKey));
  for (const r of payload.results) {
    const [, versionId, , sampleStr] = r.key.split(":");
    const version = versionBy.get(versionId);
    if (!version || seen.has(r.key)) continue;
    seen.add(r.key);
    const a = r.answer;
    cost += a.costUsd || 0;
    if (a.status === "OK") ok++; else failed++;
    await prisma.$transaction(async (tx) => {
      const exec = await tx.promptExecution.create({
        data: {
          promptId: version.promptId, promptVersionId: version.id, companyId, runBatchId: batch.id,
          engine: a.engine, model: a.model || a.engine, response: a.text || "", origin: "SCHEDULED",
          settings: a.settings as Prisma.InputJsonValue, sampleIndex: Number(sampleStr) || 0,
          webSearch: Boolean(a.settings?.webSearch), costUsd: a.costUsd, latencyMs: a.latencyMs,
          rawResponseKey: a.rawResponseKey, status: a.status, error: a.error ?? null, idempotencyKey: r.key,
          brandMentioned: r.analysis.brandMentioned, ownCited: r.analysis.ownCited,
        },
      });
      if (r.analysis.citations.length) {
        await tx.answerSource.createMany({
          data: r.analysis.citations.map((c) => ({
            executionId: exec.id, companyId, url: c.url.slice(0, 2000), normalizedUrl: c.normalizedUrl.slice(0, 2000),
            domain: c.domain.slice(0, 255), title: c.title?.slice(0, 500) || null, position: c.position ?? null,
            isOwn: c.isOwn, competitorName: c.competitorName,
          })),
        });
      }
      if (r.analysis.mentions.length) {
        await tx.citation.createMany({
          data: r.analysis.mentions.map((m) => ({
            executionId: exec.id, companyId: subjectCompany.get(m.name) ?? null, mentionedName: m.name.slice(0, 255),
            rank: m.rank, context: m.isSelf ? "self" : "competitor", confidence: 1,
          })),
        });
      }
      if (r.analysis.claims?.length) {
        await tx.answerClaim.createMany({
          data: r.analysis.claims.map((c) => ({
            executionId: exec.id, companyId, factKey: c.factKey, statedValue: c.statedValue.slice(0, 1000),
            quote: c.quote.slice(0, 2000), verdict: c.verdict, likelySourceUrl: c.likelySourceUrl ?? null,
          })),
        });
      }
    });
  }
  const updated = await prisma.runBatch.update({
    where: { id: batch.id },
    data: { completedCalls: { increment: ok }, failedCalls: { increment: failed }, costUsd: { increment: cost } },
  });
  if (payload.done) {
    await prisma.runBatch.update({ where: { id: batch.id }, data: { status: "DONE", finishedAt: new Date() } });
  }
  // The caller runs afterBatchDone(companyId, batchId) after responding (see the webhook route).
  return { batch: updated, done: payload.done, companyId };
}

/** Recompute metrics, record model-change annotations, then run downstream generators. */
export async function afterBatchDone(companyId: string, batchId: string) {
  await computeAndStoreMetrics(companyId, batchId);
  await annotateModelChanges(companyId, batchId);
  // Downstream (fixes, sources, alerts) are best-effort and must not fail the batch.
  const { generateFixesForCompany } = await import("@/lib/fixes/generate");
  const { refreshCompanySources } = await import("@/lib/sources/refresh");
  const { evaluateAlerts } = await import("./alerts");
  const { verifyMeasuringFixes } = await import("@/lib/fixes/verify");
  for (const step of [() => refreshCompanySources(companyId), () => generateFixesForCompany(companyId), () => verifyMeasuringFixes(companyId), () => evaluateAlerts(companyId)]) {
    try {
      await step();
    } catch (e) {
      console.error("[visibility] post-batch step failed", e);
    }
  }
}

/** Answers in the rolling window, shaped for the pure metric functions. */
export async function loadAnswersForMetrics(companyId: string, windowEnd = new Date(), promptSetId?: string | null) {
  const windowStart = new Date(windowEnd.getTime() - WINDOW_DAYS * 86400_000);
  const execs = await prisma.promptExecution.findMany({
    where: {
      companyId, origin: "SCHEDULED", runBatchId: { not: null }, status: "OK", executedAt: { gte: windowStart, lte: windowEnd },
      ...(promptSetId ? { prompt: { promptSetId } } : {}),
    },
    select: {
      id: true, promptId: true, engine: true, sampleIndex: true, runBatchId: true, ownCited: true,
      citations: { select: { mentionedName: true, rank: true } },
      prompt: { select: { promptSetId: true } },
    },
  });
  const answers: AnswerForMetrics[] = execs.map((e) => ({
    id: e.id, promptId: e.promptId, engine: e.engine as Engine, sampleIndex: e.sampleIndex, runBatchId: e.runBatchId,
    promptSetId: e.prompt.promptSetId, ownCited: Boolean(e.ownCited),
    mentions: Object.fromEntries(e.citations.map((c) => [c.mentionedName, c.rank])),
  }));
  return { answers, windowStart, windowEnd };
}

export async function computeAndStoreMetrics(companyId: string, runBatchId?: string) {
  const subjects = await loadSubjects(companyId);
  const { answers, windowStart, windowEnd } = await loadAnswersForMetrics(companyId);
  const rows = computeAllMetrics(answers, subjects.map((s) => ({ name: s.name, isSelf: s.isSelf })));
  if (!rows.length) return [];
  await prisma.visibilityMetric.createMany({
    data: rows.map((r) => ({
      companyId, runBatchId: runBatchId ?? null, subjectName: r.subjectName, isSelf: r.isSelf, engine: r.engine,
      windowStart, windowEnd, n: r.n, mentions: r.mentions, mentionRate: r.mentionRate,
      rangeLow: r.range?.low ?? null, rangeHigh: r.range?.high ?? null, sov: r.sov,
      ownCitations: r.ownCitations, ownCitationRate: r.ownCitationRate,
      ownCitationLow: r.ownCitationRange?.low ?? null, ownCitationHigh: r.ownCitationRange?.high ?? null,
      avgPosition: r.avgPosition, rankedMentions: r.rankedMentions, consistency: r.consistency,
      consistencyLow: r.consistencyBand?.low ?? null, consistencyHigh: r.consistencyBand?.high ?? null,
      formulaVersion: FORMULA_VERSION,
    })),
  });
  return rows;
}

/** Draw a "model change" annotation when an engine's model differs from the previous batch. */
async function annotateModelChanges(companyId: string, batchId: string) {
  const batches = await prisma.runBatch.findMany({
    where: { companyId, status: "DONE" }, orderBy: { createdAt: "desc" }, take: 2, select: { id: true, createdAt: true },
  });
  if (batches.length < 2 || batches[0].id !== batchId) return;
  const modelsOf = async (id: string) => {
    const rows = await prisma.promptExecution.groupBy({ by: ["engine", "model"], where: { runBatchId: id, status: "OK" } });
    return new Map(rows.map((r) => [r.engine, r.model]));
  };
  const [now, prev] = await Promise.all([modelsOf(batches[0].id), modelsOf(batches[1].id)]);
  for (const [engine, model] of now) {
    const before = prev.get(engine);
    if (engine && before && before !== model) {
      await prisma.annotation.create({
        data: { companyId, at: batches[0].createdAt, kind: "MODEL_CHANGE", label: `${engine}: ${before} → ${model}` },
      });
    }
  }
}
