/** AI-crawler readability audits (full, per company; or the free public audit). */
import { prisma } from "@/lib/prisma";
import { appBaseUrl, enginePost } from "@/lib/visibility/engineService";

export function normalizeDomain(input: string): string | null {
  try {
    const u = new URL(input.includes("://") ? input : `https://${input}`);
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) && u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return null;
    return u.port ? `${u.hostname}:${u.port}` : u.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export async function startAudit(opts: { companyId: string | null; domain: string; kind: "FULL" | "FREE"; email?: string; ipHash?: string; maxPages?: number; scheme?: "http" | "https" }) {
  const maxPages = opts.kind === "FREE" ? 5 : Math.min(opts.maxPages ?? 25, 50);
  let facts: string[] = [];
  let priority: string[] = [];
  if (opts.companyId) {
    const [bf, offerings] = await Promise.all([
      prisma.brandFact.findMany({ where: { companyId: opts.companyId, confirmed: true, validTo: null }, select: { value: true, key: true } }),
      prisma.entityOffering.findMany({ where: { entity: { companyId: opts.companyId }, isActive: true }, select: { name: true, url: true }, take: 15 }),
    ]);
    facts = [...bf.filter((f) => /price|plan|name|product/i.test(f.key)).map((f) => f.value), ...offerings.map((o) => o.name)].slice(0, 20);
    priority = offerings.map((o) => o.url).filter((u): u is string => Boolean(u));
  }
  const audit = await prisma.crawlerAudit.create({
    data: { companyId: opts.companyId, domain: opts.domain, kind: opts.kind, email: opts.email ?? null, ipHash: opts.ipHash ?? null, maxPages, status: "QUEUED" },
  });
  try {
    await enginePost("/crawler/audit", {
      auditId: audit.id, domain: `${opts.scheme ?? "https"}://${opts.domain}`, urls: priority, maxPages, facts,
      webhookUrl: `${appBaseUrl()}/api/receive-intel/crawler`,
    }, 30_000);
    return prisma.crawlerAudit.update({ where: { id: audit.id }, data: { status: "RUNNING" } });
  } catch (e) {
    return prisma.crawlerAudit.update({ where: { id: audit.id }, data: { status: "FAILED", error: String(e).slice(0, 500), finishedAt: new Date() } });
  }
}

type PageResult = {
  url: string; bot: string; robotsAllowed: boolean; robotsRule: string | null; robotsLine: number | null; httpStatus: number | null;
  blockedBy: string | null; rawChars: number; renderedChars: number; readableRatio: number; missingFacts: string[]; factsPresent: string[];
  jsonLdTypes: string[]; metaRobots: string[]; latencyMs: number | null; verdict: string; issues: unknown[]; rawExcerpt: string;
  renderedExcerpt: string; missingSections: string[];
};

export async function persistAuditResult(payload: {
  auditId: string; status: "DONE" | "FAILED"; error?: string; results?: PageResult[]; perBot?: unknown; robots?: unknown;
  siteIssues?: unknown; pages?: string[]; hasLlmsTxt?: boolean | null;
}) {
  const audit = await prisma.crawlerAudit.findUnique({ where: { id: payload.auditId } });
  if (!audit) throw new Error("Unknown audit");
  if (audit.status === "DONE") return audit;
  if (payload.status === "FAILED") {
    return prisma.crawlerAudit.update({ where: { id: audit.id }, data: { status: "FAILED", error: payload.error?.slice(0, 500), finishedAt: new Date() } });
  }
  const results = payload.results ?? [];
  await prisma.crawlerPageResult.createMany({
    data: results.map((r) => ({
      auditId: audit.id, url: r.url.slice(0, 2000), bot: r.bot, robotsAllowed: r.robotsAllowed, robotsRule: r.robotsRule?.slice(0, 500) ?? null,
      robotsLine: r.robotsLine, httpStatus: r.httpStatus, blockedBy: r.blockedBy, rawChars: r.rawChars, renderedChars: r.renderedChars,
      readableRatio: r.readableRatio, missingFacts: r.missingFacts, factsPresent: r.factsPresent, jsonLdTypes: r.jsonLdTypes,
      metaRobots: r.metaRobots, latencyMs: r.latencyMs, verdict: r.verdict, issues: r.issues as object, rawExcerpt: r.rawExcerpt,
      renderedExcerpt: r.renderedExcerpt, missingSections: r.missingSections,
    })),
  });
  const updated = await prisma.crawlerAudit.update({
    where: { id: audit.id },
    data: {
      status: "DONE", finishedAt: new Date(), siteIssues: (payload.siteIssues ?? []) as object,
      summary: { perBot: payload.perBot, robots: payload.robots, pages: payload.pages, hasLlmsTxt: payload.hasLlmsTxt } as object,
    },
  });
  if (audit.companyId) {
    const { syncCrawlerFixes } = await import("@/lib/fixes/generate");
    await syncCrawlerFixes(audit.companyId);
  }
  return updated;
}

/** Headline for the free audit: the worst page for GPTBot. */
export function headline(pages: Array<{ url: string; bot: string; verdict: string; readableRatio: number; blockedBy: string | null; robotsAllowed: boolean; missingFacts: string[] }>) {
  const gpt = pages.filter((p) => p.bot === "GPTBot" && p.verdict !== "UNKNOWN"); // UNKNOWN = the site rate-limited our checker
  const worst = [...gpt].sort((a, b) => a.readableRatio - b.readableRatio)[0];
  const blockedBots = [...new Set(pages.filter((p) => p.blockedBy || !p.robotsAllowed).map((p) => p.bot))];
  return { worst, blockedBots, failing: gpt.filter((p) => p.verdict === "FAIL").length, checked: gpt.length };
}
