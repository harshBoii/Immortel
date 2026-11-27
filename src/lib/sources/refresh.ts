/**
 * Source map: which pages engines cite for the brand's prompts, their type, and whether the brand
 * (or a competitor) is present on them. Pitch list = cited third-party sources where the brand is absent.
 */
import { prisma } from "@/lib/prisma";
import { appBaseUrl, enginePost } from "@/lib/visibility/engineService";
import { loadSubjects } from "@/lib/visibility/subjects";
import { WINDOW_DAYS } from "@/lib/visibility/metrics";
import { pitchScore, registrable } from "./score";
import { decodeEntities } from "@/lib/text/htmlEntities";

export { pitchScore, registrable };

export type SourceKind =
  | "REVIEW" | "FORUM" | "VIDEO" | "REFERENCE" | "EDITORIAL" | "DIRECTORY" | "SOCIAL" | "GOVERNMENT"
  | "MARKETPLACE" | "BLOG" | "LISTICLE" | "COMPARISON" | "VENDOR" | "OWN" | "COMPETITOR" | "OTHER";

/**
 * Pitch targets are only news/editorial articles from the curated domain list ("domain"): there, "this page
 * doesn't mention you" means a writer to pitch. Not review sites/directories/marketplaces — the cited page is
 * often another product's listing, and you may already have your own listing on that site, which a per-page
 * check can't see. URL-path guesses and model labels can't tell an independent "best of" article from a rival
 * vendor's own page, so those are never recommended either.
 */
const PITCHABLE = new Set<SourceKind>(["EDITORIAL"]);
/** Current classification labels; anything else (older "rules"/"llm" rows) is re-classified. */
const CURRENT_LABELS = ["domain", "path", "llm2"];

export type SourceRow = {
  normalizedUrl: string;
  domain: string;
  title: string | null;
  /** True when `kind` is known reliably (own site, a tracked competitor, or the curated domain list). */
  kindReliable: boolean;
  kind: SourceKind;
  cited: number;
  engines: string[];
  prompts: number;
  promptValue: number;
  isOwn: boolean;
  competitorName: string | null;
  brandPresent: boolean | null;
  competitorsPresent: string[];
  lastCheckedAt: Date | null;
  pitchStatus: string;
  contactNote: string | null;
  wrongFactKeys: string[];
  pitchScore: number;
};

/** Aggregate cited sources in the window (each URL counted once per answer). */
export async function loadSourceMap(companyId: string, opts: { engine?: string; kind?: string } = {}): Promise<SourceRow[]> {
  const since = new Date(Date.now() - WINDOW_DAYS * 86400_000);
  const rows = await prisma.answerSource.findMany({
    where: {
      companyId,
      execution: { origin: "SCHEDULED", runBatchId: { not: null }, status: "OK", executedAt: { gte: since }, ...(opts.engine ? { engine: opts.engine as never } : {}) },
    },
    select: {
      normalizedUrl: true, domain: true, title: true, isOwn: true, competitorName: true, executionId: true,
      execution: { select: { engine: true, promptId: true, prompt: { select: { revenue: { select: { estimatedRevenue: true } } } } } },
    },
  });
  const agg = new Map<string, { title: string | null; domain: string; isOwn: boolean; competitorName: string | null; answers: Set<string>; engines: Set<string>; prompts: Map<string, number> }>();
  for (const r of rows) {
    const a = agg.get(r.normalizedUrl) ?? {
      title: r.title, domain: r.domain, isOwn: r.isOwn, competitorName: r.competitorName,
      answers: new Set<string>(), engines: new Set<string>(), prompts: new Map<string, number>(),
    };
    a.answers.add(r.executionId);
    if (r.execution.engine) a.engines.add(r.execution.engine);
    a.prompts.set(r.execution.promptId, r.execution.prompt.revenue?.estimatedRevenue ?? 0);
    if (!a.title && r.title) a.title = r.title;
    agg.set(r.normalizedUrl, a);
  }
  const [known, domains] = await Promise.all([
    prisma.companySource.findMany({ where: { companyId, normalizedUrl: { in: [...agg.keys()] } } }),
    prisma.sourceDomain.findMany({ where: { domain: { in: [...new Set([...agg.values()].map((a) => registrable(a.domain)))] } } }),
  ]);
  const knownBy = new Map(known.map((k) => [k.normalizedUrl, k]));
  const kindBy = new Map(domains.map((d) => [d.domain, d.kind as SourceKind]));
  const howBy = new Map(domains.map((d) => [d.domain, d.classifiedBy]));
  const maxValue = Math.max(1, ...[...agg.values()].flatMap((a) => [...a.prompts.values()]));
  const out: SourceRow[] = [...agg.entries()].map(([url, a]) => {
    const k = knownBy.get(url);
    const kind: SourceKind = a.isOwn ? "OWN" : a.competitorName ? "COMPETITOR" : kindBy.get(registrable(a.domain)) ?? "OTHER";
    // Prompt value weight: 1 + normalised estimated revenue (labelled as an estimate in the UI).
    const promptValue = [...a.prompts.values()].reduce((s, v) => s + 1 + v / maxValue, 0);
    const brandAbsent = !a.isOwn && !a.competitorName && k?.brandPresent === false;
    return {
      normalizedUrl: url, domain: a.domain, title: decodeEntities(k?.title ?? a.title), kind, cited: a.answers.size,
      kindReliable: a.isOwn || Boolean(a.competitorName) || howBy.get(registrable(a.domain)) === "domain",
      engines: [...a.engines].sort(), prompts: a.prompts.size, promptValue: Math.round(promptValue * 100) / 100,
      isOwn: a.isOwn, competitorName: a.competitorName, brandPresent: a.isOwn ? true : k?.brandPresent ?? null,
      competitorsPresent: k?.competitorsPresent ?? [], lastCheckedAt: k?.lastCheckedAt ?? null,
      pitchStatus: k?.pitchStatus ?? "not_started", contactNote: k?.contactNote ?? null, wrongFactKeys: k?.wrongFactKeys ?? [],
      pitchScore: brandAbsent && PITCHABLE.has(kind) && howBy.get(registrable(a.domain)) === "domain" ? pitchScore(a.answers.size, a.engines.size, promptValue) : 0,
    };
  });
  const filtered = opts.kind ? out.filter((r) => r.kind === opts.kind) : out;
  return filtered.sort((x, y) => y.cited - x.cited || y.engines.length - x.engines.length);
}

/** After each batch: upsert CompanySource rows, classify unknown domains, queue presence checks. */
export async function refreshCompanySources(companyId: string) {
  const sources = await loadSourceMap(companyId);
  if (!sources.length) return { sources: 0 };
  const third = sources.filter((s) => !s.isOwn && !s.competitorName);
  for (const s of third.slice(0, 300)) {
    await prisma.companySource.upsert({
      where: { companyId_normalizedUrl: { companyId, normalizedUrl: s.normalizedUrl } },
      create: { companyId, normalizedUrl: s.normalizedUrl, domain: s.domain, title: s.title },
      update: { title: s.title ?? undefined },
    });
  }
  // Classify unknown domains (rules + LLM fallback in the engine service).
  const doms = [...new Set(third.map((s) => registrable(s.domain)))];
  const known = new Set((await prisma.sourceDomain.findMany({
    where: { domain: { in: doms }, classifiedBy: { in: CURRENT_LABELS } },
    select: { domain: true },
  })).map((d) => d.domain));
  const unknown = third.filter((s) => !known.has(registrable(s.domain)));
  const firstByDomain = new Map<string, SourceRow>();
  for (const s of unknown) if (!firstByDomain.has(registrable(s.domain))) firstByDomain.set(registrable(s.domain), s);
  if (firstByDomain.size) {
    const res = await enginePost<{ items: Array<{ url: string; domain: string; kind: string; classifiedBy: string }> }>(
      "/sources/classify",
      { items: [...firstByDomain.values()].slice(0, 60).map((s) => ({ url: s.normalizedUrl, title: s.title ?? "" })) },
      90_000
    );
    for (const it of res.items) {
      await prisma.sourceDomain.upsert({
        where: { domain: it.domain },
        create: { domain: it.domain, kind: it.kind, classifiedBy: it.classifiedBy },
        update: { kind: it.kind, classifiedBy: it.classifiedBy },
      });
    }
  }
  // Presence checks for the most-cited sources not checked in 30 days.
  const stale = third
    .filter((s) => !s.lastCheckedAt || s.lastCheckedAt.getTime() < Date.now() - 30 * 86400_000)
    .slice(0, 40)
    .map((s) => s.normalizedUrl);
  if (stale.length) await queuePresenceCheck(companyId, stale);
  await linkWrongFactsToSources(companyId);
  return { sources: sources.length, classified: firstByDomain.size, presenceQueued: stale.length };
}

export async function queuePresenceCheck(companyId: string, urls: string[], sync = false) {
  const subjects = await loadSubjects(companyId);
  const self = subjects.find((s) => s.isSelf)!;
  const body = {
    jobId: companyId, urls, brandNames: [self.name, ...self.aliases],
    competitors: Object.fromEntries(subjects.filter((s) => !s.isSelf).map((s) => [s.name, s.aliases])),
    webhookUrl: sync ? "" : `${appBaseUrl()}/api/receive-intel/presence`, sync,
  };
  const res = await enginePost<{ results?: PresenceResult[] }>("/sources/presence", body, sync ? 180_000 : 30_000);
  if (sync && res.results) await savePresenceResults(companyId, res.results);
  return res;
}

export type PresenceResult = { url: string; ok: boolean; title?: string; brandPresent?: boolean; competitorsPresent?: string[]; snapshotHash?: string };

export async function savePresenceResults(companyId: string, results: PresenceResult[]) {
  for (const r of results) {
    if (!r.ok) {
      await prisma.companySource.updateMany({ where: { companyId, normalizedUrl: r.url }, data: { lastCheckedAt: new Date() } });
      continue;
    }
    await prisma.companySource.updateMany({
      where: { companyId, normalizedUrl: r.url },
      data: {
        brandPresent: r.brandPresent ?? null, competitorsPresent: r.competitorsPresent ?? [],
        snapshotHash: r.snapshotHash ?? null, lastCheckedAt: new Date(), ...(r.title ? { title: r.title.slice(0, 500) } : {}),
      },
    });
  }
}

/** Tag sources that carry a wrong fact (from claim origin search). */
async function linkWrongFactsToSources(companyId: string) {
  const claims = await prisma.answerClaim.findMany({
    where: { companyId, verdict: { in: ["CONTRADICTS", "OUTDATED"] }, likelySourceUrl: { not: null }, factKey: { not: null } },
    select: { factKey: true, likelySourceUrl: true },
  });
  const { normalizeUrl } = await import("./normalize");
  const byUrl = new Map<string, Set<string>>();
  for (const c of claims) {
    const u = normalizeUrl(c.likelySourceUrl!);
    byUrl.set(u, (byUrl.get(u) ?? new Set()).add(c.factKey!));
  }
  for (const [url, keys] of byUrl) {
    await prisma.companySource.updateMany({ where: { companyId, normalizedUrl: url }, data: { wrongFactKeys: [...keys] } });
  }
}
