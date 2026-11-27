/**
 * Fix generators. Each fix carries evidence (prompts → answers → sources / crawler pages / facts /
 * chat messages). Fixes are drafts: never auto-approved or auto-published. Re-running updates
 * DRAFT / IN_REVIEW fixes and never resurrects dismissed or published ones.
 */
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { WINDOW_DAYS, pct } from "@/lib/visibility/metrics";
import { loadSourceMap } from "@/lib/sources/refresh";
import { evidenceConfidence, fixPriority, type Effort } from "./priority";
import { stripMarkdown } from "@/lib/markdown/mini";
import { JUNK_PATH, blockedForEveryone, inconclusive, pathOf } from "@/lib/crawler/present";

type Evidence = { kind: string; refId: string; label?: string; quote?: string };
type FixDraft = {
  type: string; title: string; dedupeKey: string; impact: number; confidence: number; effort: Effort;
  why: string; expectedEffect?: string; targetUrl?: string | null; publishTarget: string;
  payload?: Record<string, unknown>; evidence: Evidence[];
};

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trim()}…` : s);
const h = (s: string) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 16);

export async function upsertFix(companyId: string, f: FixDraft) {
  const priority = fixPriority(f.impact, f.confidence, f.effort);
  const existing = await prisma.fix.findUnique({ where: { companyId_dedupeKey: { companyId, dedupeKey: f.dedupeKey } } });
  // A draft the system retired (evidence went away) comes back when the evidence does. Anything a person
  // dismissed, approved or published is never resurrected.
  const revive = existing?.status === "DISMISSED" && Boolean((existing.payload as { autoRetired?: boolean } | null)?.autoRetired);
  if (existing && !revive && !["DRAFT", "IN_REVIEW"].includes(existing.status)) return existing;
  const data = {
    type: f.type, title: f.title.slice(0, 500), impact: f.impact, confidence: f.confidence, effort: f.effort, priority,
    why: f.why, expectedEffect: f.expectedEffect ?? null, targetUrl: f.targetUrl ?? null, publishTarget: f.publishTarget,
    payload: (f.payload ?? {}) as object,
  };
  const fix = existing
    ? await prisma.fix.update({
        where: { id: existing.id },
        data: { ...data, ...(revive ? { status: "DRAFT" } : {}), payload: { ...(existing.payload as object), ...data.payload, autoRetired: false } },
      })
    : await prisma.fix.create({ data: { companyId, dedupeKey: f.dedupeKey, status: "DRAFT", ...data } });
  if (revive) await prisma.fixEvent.create({ data: { fixId: fix.id, actor: "system", fromStatus: "DISMISSED", toStatus: "DRAFT", note: "Evidence found again" } });
  await prisma.fixEvidence.deleteMany({ where: { fixId: fix.id } });
  if (f.evidence.length) {
    await prisma.fixEvidence.createMany({
      data: f.evidence.slice(0, 25).map((e) => ({ fixId: fix.id, kind: e.kind, refId: e.refId, label: e.label?.slice(0, 500) ?? null, quote: e.quote?.slice(0, 1000) ?? null })),
    });
  }
  if (!existing) await prisma.fixEvent.create({ data: { fixId: fix.id, actor: "system", toStatus: "DRAFT", note: "Generated from evidence" } });
  return fix;
}

function snippet(raw: string, needle?: string, len = 220): string {
  if (!raw) return "";
  const text = stripMarkdown(raw);
  const i = needle ? text.toLowerCase().indexOf(needle.toLowerCase()) : -1;
  const start = Math.max(0, i - 60);
  return (start > 0 ? "…" : "") + text.slice(start, start + len).replace(/\s+/g, " ").trim() + "…";
}

// ── Crawler ─────────────────────────────────────────────────────────────────
type CrawlerBasis = { full: boolean; pages: Set<string>; bots: Set<string> } | null;

/**
 * Crawler fixes from the newest *conclusive* audit. A check the site rate-limited (HTTP 429 / Cloudflare 1015)
 * says nothing about how the AI bots are treated, so it never produces "blocked" fixes. `basis: false` means
 * there is no conclusive audit — callers must not retire existing crawler fixes on that.
 */
export async function crawlerFixesWithBasis(companyId: string): Promise<{ drafts: FixDraft[]; basis: CrawlerBasis }> {
  const recent = await prisma.crawlerAudit.findMany({
    where: { companyId, status: "DONE" }, orderBy: { createdAt: "desc" }, take: 5, include: { pages: true },
  });
  // Newest audit with any conclusive results. If the site rate-limited part of it, only the pages and bots it
  // actually read count (and site-level findings like "no llms.txt" are not trusted).
  const audit = recent.find((a) => a.pages.some((p) => !inconclusive(p)));
  if (!audit) return { drafts: [], basis: null };
  const site = (audit.siteIssues as Array<{ code: string }> | null) ?? [];
  const full = !site.some((s) => s.code === "RATE_LIMITED") && !audit.pages.some(inconclusive);
  const ok = audit.pages.filter((p) => !inconclusive(p));
  return {
    drafts: crawlerDrafts(audit, full),
    basis: { full, pages: new Set(ok.map((p) => p.url)), bots: new Set(ok.map((p) => p.bot)) },
  };
}

export async function crawlerFixes(companyId: string): Promise<FixDraft[]> {
  return (await crawlerFixesWithBasis(companyId)).drafts;
}

function crawlerDrafts(audit: Awaited<ReturnType<typeof prisma.crawlerAudit.findMany<{ include: { pages: true } }>>>[number], full: boolean): FixDraft[] {
  const out: FixDraft[] = [];
  const bots = [...new Set(audit.pages.map((p) => p.bot))];
  for (const bot of bots) {
    const rows = audit.pages.filter((p) => p.bot === bot && !inconclusive(p) && !JUNK_PATH.test(pathOf(p.url)));
    const robots = rows.filter((p) => !p.robotsAllowed);
    if (robots.length) {
      out.push({
        type: "CRAWLER_ACCESS", title: `robots.txt blocks ${bot}`, dedupeKey: `crawler:robots:${bot}`,
        impact: Math.min(1, robots.length / Math.max(1, rows.length)) , confidence: 1, effort: "S",
        why: `${bot} is disallowed on ${robots.length} of ${rows.length} checked pages (${robots[0].robotsRule ?? "Disallow"}${robots[0].robotsLine ? `, line ${robots[0].robotsLine}` : ""}).`,
        expectedEffect: `${bot} can read your pages again.`, publishTarget: "MANUAL",
        payload: { instructions: `Edit robots.txt: remove or narrow "${robots[0].robotsRule}" for User-agent: ${bot}.` },
        evidence: robots.slice(0, 10).map((p) => ({ kind: "CRAWLER_PAGE", refId: p.id, label: `${p.url} · ${bot}`, quote: p.robotsRule ?? undefined })),
      });
    }
    const blocked = rows.filter((p) => p.blockedBy && !blockedForEveryone(p));
    if (blocked.length) {
      out.push({
        type: "CRAWLER_ACCESS", title: `${bot} is blocked by your server/CDN (${blocked[0].blockedBy})`, dedupeKey: `crawler:cdn:${bot}`,
        impact: Math.min(1, blocked.length / Math.max(1, rows.length)), confidence: 0.8, effort: "S",
        why: `${blocked.length} of ${rows.length} pages returned ${blocked[0].blockedBy} to ${bot}'s user agent. (Simulated from Immortel's servers; your CDN may treat the real bot differently.)`,
        expectedEffect: `${bot} can fetch your pages.`, publishTarget: "MANUAL",
        payload: { instructions: `Allow verified ${bot} in your CDN/WAF bot settings (e.g. Cloudflare → Security → Bots).` },
        evidence: blocked.slice(0, 10).map((p) => ({ kind: "CRAWLER_PAGE", refId: p.id, label: `${p.url} · HTTP ${p.httpStatus}` })),
      });
    }
  }
  const byUrl = new Map<string, typeof audit.pages>();
  for (const p of audit.pages.filter((r) => !inconclusive(r) && !JUNK_PATH.test(pathOf(r.url)))) byUrl.set(p.url, [...(byUrl.get(p.url) ?? []), p]);
  for (const [url, rows] of byUrl) {
    const gpt = rows.find((r) => r.bot === "GPTBot") ?? rows[0];
    const issues = (gpt.issues as Array<{ code: string; detail: string }>) ?? [];
    const codes = new Set(issues.map((i) => i.code));
    if (codes.has("LOW_RAW_TEXT") || codes.has("FACTS_NEED_JS")) {
      const missing = gpt.missingFacts.length ? ` Missing without JavaScript: ${gpt.missingFacts.join(", ")}.` : "";
      out.push({
        type: "JS_CONTENT", title: `${new URL(url).pathname || "/"} is ${Math.round(gpt.readableRatio * 100)}% readable without JavaScript`,
        dedupeKey: `crawler:js:${h(url)}`, impact: gpt.missingFacts.length ? 0.9 : 0.6, confidence: 0.9,
        effort: "M", targetUrl: url,
        why: `AI crawlers that don't run JavaScript see ${gpt.rawChars} characters here vs ${gpt.renderedChars} for a visitor.${missing}`,
        expectedEffect: "Engines can read and quote this page.", publishTarget: "MANUAL",
        payload: { instructions: "Server-render this content (SSR/SSG), or add a static HTML fallback and Offer/FAQ JSON-LD with the key facts.", missingFacts: gpt.missingFacts },
        evidence: [{ kind: "CRAWLER_PAGE", refId: gpt.id, label: `${url} · ${gpt.bot}`, quote: (gpt.missingSections as string[] | null)?.[0] }],
      });
    }
    // Structured data matters on the homepage and the pages engines quote facts from — not /terms or /careers.
    const key = pathOf(url) === "/" || /pricing|plans|product|features|faq/i.test(pathOf(url));
    if (codes.has("NO_JSONLD") && key) {
      out.push({
        type: "STRUCTURED_DATA", title: `Add structured data to ${new URL(url).pathname || "/"}`, dedupeKey: `schema:${h(url)}`,
        impact: 0.4, confidence: 0.9, effort: "S", targetUrl: url,
        why: "No JSON-LD found. Organization / Product / Offer / FAQPage markup helps engines extract facts correctly.",
        publishTarget: "WORDPRESS", payload: { schemaKind: /pricing|plans/.test(url) ? "Offer" : "Organization" },
        evidence: [{ kind: "CRAWLER_PAGE", refId: gpt.id, label: url }],
      });
    }
  }
  const site = (audit.siteIssues as Array<{ code: string }> | null) ?? [];
  if (full && site.some((s) => s.code === "NO_LLMS_TXT")) {
    out.push({
      type: "ENTITY", title: "Publish /llms.txt with your key facts", dedupeKey: "entity:llms",
      impact: 0.2, confidence: 0.6, effort: "S", why: "No /llms.txt found. A short, factual summary helps some AI tools understand your brand.",
      publishTarget: "WORDPRESS", payload: { kind: "llms_txt" }, evidence: [{ kind: "CRAWLER_PAGE", refId: audit.id, label: `${audit.domain}/llms.txt → 404` }],
    });
  }
  return out;
}

// ── Missing content (prompts where you're absent) ───────────────────────────
export async function contentFixes(companyId: string): Promise<FixDraft[]> {
  const since = new Date(Date.now() - WINDOW_DAYS * 86400_000);
  const execs = await prisma.promptExecution.findMany({
    where: { companyId, origin: "SCHEDULED", runBatchId: { not: null }, status: "OK", executedAt: { gte: since } },
    select: {
      id: true, promptId: true, engine: true, response: true, brandMentioned: true, ownCited: true, executedAt: true,
      prompt: { select: { query: true, revenue: { select: { estimatedRevenue: true } } } },
      citations: { select: { mentionedName: true, context: true } },
    },
  });
  const byPrompt = new Map<string, typeof execs>();
  for (const e of execs) byPrompt.set(e.promptId, [...(byPrompt.get(e.promptId) ?? []), e]);
  const maxRev = Math.max(1, ...execs.map((e) => e.prompt.revenue?.estimatedRevenue ?? 0));
  const out: FixDraft[] = [];
  for (const [promptId, rows] of byPrompt) {
    const n = rows.length;
    const named = rows.filter((r) => r.brandMentioned).length;
    const rate = named / n;
    if (rate >= 0.25 || n < 3) continue;
    const engines = [...new Set(rows.map((r) => r.engine))];
    const absentEngines = engines.filter((e) => rows.filter((r) => r.engine === e).every((r) => !r.brandMentioned));
    const rivals = new Map<string, number>();
    for (const r of rows) for (const c of r.citations) if (c.context === "competitor") rivals.set(c.mentionedName, (rivals.get(c.mentionedName) ?? 0) + 1);
    const topRivals = [...rivals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    const value = (rows[0].prompt.revenue?.estimatedRevenue ?? 0) / maxRev;
    const query = rows[0].prompt.query;
    const sample = rows.filter((r) => !r.brandMentioned).slice(0, 3);
    out.push({
      type: "MISSING_CONTENT", title: `Citable answer for "${query.slice(0, 120)}"`, dedupeKey: `content:prompt:${promptId}`,
      impact: Math.min(1, 0.4 + 0.6 * (1 - rate) * (0.5 + 0.5 * value)), confidence: evidenceConfidence(n, absentEngines.length, engines.length),
      effort: "S",
      why: `You're named in ${named} of ${n} answers (${pct(rate)}) for this prompt.${topRivals.length ? ` Engines name ${topRivals.map(([r, c]) => `${r} (${c}×)`).join(", ")} instead.` : ""}`,
      expectedEffect: "A clear, citable answer on your site gives engines something to quote (estimate, not a promise).",
      publishTarget: "WORDPRESS", payload: { query, promptId, format: "faq" },
      evidence: [
        { kind: "PROMPT", refId: promptId, label: query },
        ...sample.map((s) => ({ kind: "ANSWER", refId: s.id, label: `${s.engine} · ${s.executedAt.toISOString().slice(0, 10)}`, quote: snippet(s.response, topRivals[0]?.[0]) })),
      ],
    });
  }
  return out;
}

// ── Unanswered visitor questions (Ask AI) ───────────────────────────────────
export async function visitorFixes(companyId: string): Promise<FixDraft[]> {
  const sessions = await prisma.askAiSession.findMany({
    where: { companyId, optedOut: false, startedAt: { gte: new Date(Date.now() - 30 * 86400_000) }, unanswered: { isEmpty: false } },
    select: { id: true, unanswered: true },
  });
  const counts = new Map<string, { q: string; ids: string[] }>();
  for (const s of sessions) for (const q of s.unanswered) {
    const key = q.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
    const cur = counts.get(key) ?? { q, ids: [] };
    cur.ids.push(s.id);
    counts.set(key, cur);
  }
  return [...counts.values()].filter((c) => c.ids.length >= 2).map((c) => ({
    type: "MISSING_CONTENT", title: `Answer a question visitors ask: "${c.q.slice(0, 120)}"`, dedupeKey: `content:visitor:${h(c.q.toLowerCase())}`,
    impact: Math.min(1, 0.3 + c.ids.length * 0.1), confidence: Math.min(1, 0.4 + c.ids.length * 0.1), effort: "S" as Effort,
    why: `${c.ids.length} visitors asked this in Ask AI chats and nobody answered it.`,
    publishTarget: "WORDPRESS", payload: { query: c.q, format: "faq" },
    evidence: c.ids.slice(0, 10).map((id) => ({ kind: "CHAT_MESSAGE", refId: id, label: "Ask AI chat", quote: c.q })),
  }));
}

// ── Wrong facts ─────────────────────────────────────────────────────────────
export async function factFixes(companyId: string): Promise<FixDraft[]> {
  const [claims, facts, company] = await Promise.all([
    prisma.answerClaim.findMany({
      where: { companyId, verdict: { in: ["CONTRADICTS", "OUTDATED"] }, factKey: { not: null }, createdAt: { gte: new Date(Date.now() - WINDOW_DAYS * 86400_000) } },
      select: { id: true, executionId: true, factKey: true, statedValue: true, quote: true, verdict: true, likelySourceUrl: true, execution: { select: { engine: true } } },
    }),
    prisma.brandFact.findMany({ where: { companyId, validTo: null, confirmed: true } }),
    prisma.company.findUnique({ where: { id: companyId }, select: { domain: true, website: true } }),
  ]);
  const own = (company?.domain || (company?.website ? new URL(company.website).hostname : "")).replace(/^www\./, "");
  const factBy = new Map(facts.map((f) => [f.key, f]));
  const groups = new Map<string, typeof claims>();
  for (const c of claims) {
    const src = c.likelySourceUrl ? new URL(c.likelySourceUrl).hostname.replace(/^www\./, "") : "unknown";
    const k = `${c.factKey}|${src}`;
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  const out: FixDraft[] = [];
  for (const [k, rows] of groups) {
    const [factKey, src] = k.split("|");
    const fact = factBy.get(factKey);
    if (!fact) continue;
    const isOwn = Boolean(own) && src.endsWith(own);
    const urgent = fact.severity === "URGENT";
    const engines = [...new Set(rows.map((r) => r.execution.engine))];
    out.push({
      type: isOwn ? "WRONG_FACT_OWN" : "WRONG_FACT_THIRD_PARTY",
      title: `${rows[0].verdict === "OUTDATED" ? "Outdated" : "Wrong"} ${fact.label.toLowerCase()}: "${short(rows[0].statedValue, 70)}"${src !== "unknown" ? ` (from ${src})` : ""}`,
      dedupeKey: `fact:${factKey}:${src}`, impact: urgent ? 1 : fact.severity === "HIGH" ? 0.7 : 0.4,
      confidence: evidenceConfidence(rows.length * 6, engines.length, Math.max(engines.length, 1)), effort: isOwn ? "S" : "M",
      targetUrl: rows[0].likelySourceUrl,
      why: `${engines.join(", ")} state "${rows[0].statedValue}"; the true value is "${fact.value}${fact.unit ? " " + fact.unit : ""}" (since ${fact.validFrom.toISOString().slice(0, 10)}).`,
      expectedEffect: "Engines stop repeating the wrong value once the source is corrected (timing not guaranteed).",
      publishTarget: isOwn ? "WORDPRESS" : "PITCH_LIST",
      payload: { factKey, wrongValue: rows[0].statedValue, trueValue: fact.value, sourceUrl: rows[0].likelySourceUrl },
      evidence: [
        { kind: "FACT", refId: fact.id, label: `${fact.label}: ${fact.value}` },
        ...rows.slice(0, 5).map((r) => ({ kind: "ANSWER", refId: r.executionId, label: `${r.execution.engine} said "${r.statedValue}"`, quote: r.quote })),
        ...(rows[0].likelySourceUrl ? [{ kind: "SOURCE", refId: rows[0].likelySourceUrl, label: src }] : []),
      ],
    });
  }
  return out;
}

// ── Earned media (pitch list) ───────────────────────────────────────────────
export async function earnedMediaFixes(companyId: string): Promise<FixDraft[]> {
  const sources = (await loadSourceMap(companyId)).filter((s) => s.pitchScore > 0 && s.cited >= 3).slice(0, 5);
  return sources.map((s) => ({
    type: "EARNED_MEDIA", title: `Get listed on ${s.title ? `"${s.title.slice(0, 80)}"` : s.domain}`, dedupeKey: `earned:${h(s.normalizedUrl)}`,
    impact: Math.min(1, 0.3 + s.cited / 40), confidence: evidenceConfidence(s.cited * 3, s.engines.length, 4), effort: "L" as Effort,
    targetUrl: s.normalizedUrl,
    why: `Engines cited this ${s.kind.toLowerCase()} ${s.cited}× across ${s.engines.length} engine(s); you're not on it${s.competitorsPresent.length ? ` but ${s.competitorsPresent.join(", ")} are` : ""}.`,
    publishTarget: "PITCH_LIST", payload: { normalizedUrl: s.normalizedUrl },
    evidence: [{ kind: "SOURCE", refId: s.normalizedUrl, label: `${s.domain} · cited ${s.cited}×` }],
  }));
}

// ── Bounty (existing opportunities) folded into the queue ───────────────────
export async function bountyFixes(companyId: string): Promise<FixDraft[]> {
  const bounties = await prisma.citationBounty.findMany({ where: { companyId, status: "OPEN" }, orderBy: { confidence: "desc" }, take: 15 });
  return bounties.map((b) => ({
    type: "MISSING_CONTENT", title: `Content opportunity: "${b.query.slice(0, 120)}"`, dedupeKey: `content:bounty:${b.id}`,
    impact: Math.min(1, 0.3 + (b.estimatedRevenue ? Math.min(0.5, Math.log10(1 + b.estimatedRevenue) / 10) : 0)), confidence: Math.min(1, b.confidence),
    effort: b.difficulty === "HARD" ? "L" : b.difficulty === "MEDIUM" ? "M" : "S",
    why: `Bounty opportunity (${b.difficulty.toLowerCase()})${b.estimatedRevenue ? `, estimated value ${Math.round(b.estimatedRevenue)}/mo (estimate)` : ""}.`,
    publishTarget: "WORDPRESS", payload: { query: b.query, bountyId: b.id, format: "page" },
    evidence: [{ kind: "PROMPT", refId: b.id, label: b.query }],
  }));
}

export async function generateFixesForCompany(companyId: string) {
  const run = async (g: (id: string) => Promise<FixDraft[]>) => {
    try {
      return { ok: true, drafts: await g(companyId) };
    } catch (e) {
      console.error("[fixes] generator failed", e);
      return { ok: false, drafts: [] as FixDraft[] };
    }
  };
  const crawlerRes = await crawlerFixesWithBasis(companyId).catch(() => null);
  const crawler = { ok: false, drafts: crawlerRes?.drafts ?? [] };
  const [content, visitor, bounty, facts, earned] = await Promise.all([contentFixes, visitorFixes, bountyFixes, factFixes, earnedMediaFixes].map(run));
  const all = [crawler, content, visitor, bounty, facts, earned].flatMap((r) => r.drafts);
  for (const f of all) await upsertFix(companyId, f);
  const keep = new Set(all.map((f) => f.dedupeKey));
  // Retire stale drafts only for generator families that ran successfully (a failure must not wipe fixes).
  const families: Array<[boolean, (k: string) => boolean]> = [
    [crawler.ok, CRAWLER_FAMILY],
    [content.ok && visitor.ok && bounty.ok, (k) => k.startsWith("content:")],
    [facts.ok, (k) => k.startsWith("fact:")],
    [earned.ok, (k) => k.startsWith("earned:")],
  ];
  for (const [ok, match] of families) if (ok) await retireStale(companyId, match, keep);
  if (crawlerRes) await retireCrawlerDrafts(companyId, keep, crawlerRes.basis);
  return all.length;
}

const CRAWLER_FAMILY = (k: string) => k.startsWith("crawler:") || k.startsWith("schema:") || k === "entity:llms";

/** After a crawler check: refresh crawler fixes and retire the ones the new (conclusive) check no longer supports. */
export async function syncCrawlerFixes(companyId: string) {
  const { drafts, basis } = await crawlerFixesWithBasis(companyId);
  for (const f of drafts) await upsertFix(companyId, f);
  await retireCrawlerDrafts(companyId, new Set(drafts.map((f) => f.dedupeKey)), basis);
}

/**
 * Retire crawler drafts nobody has touched when:
 *  - all their evidence is inconclusive (the site rate-limited our checker) — those were never real findings;
 *  - or the newest conclusive check read that page / that bot and no longer finds the problem;
 *  - or (llms.txt) a fully conclusive check no longer reports it.
 */
async function retireCrawlerDrafts(companyId: string, keep: Set<string>, basis: CrawlerBasis) {
  const drafts = await prisma.fix.findMany({
    where: { companyId, status: "DRAFT" },
    select: { id: true, dedupeKey: true, targetUrl: true, payload: true, events: { select: { actor: true } }, evidence: { select: { kind: true, refId: true } } },
  });
  for (const f of drafts) {
    if (!CRAWLER_FAMILY(f.dedupeKey) || keep.has(f.dedupeKey) || f.events.some((e) => e.actor !== "system")) continue;
    const refs = f.evidence.filter((e) => e.kind === "CRAWLER_PAGE").map((e) => e.refId);
    const [rows, audits] = await Promise.all([
      prisma.crawlerPageResult.findMany({ where: { id: { in: refs } }, select: { httpStatus: true, verdict: true, issues: true } }),
      prisma.crawlerAudit.findMany({ where: { id: { in: refs } }, select: { siteIssues: true, pages: { select: { httpStatus: true, verdict: true, issues: true } } } }),
    ]);
    const auditInconclusive = (a: (typeof audits)[number]) =>
      ((a.siteIssues as Array<{ code: string }> | null) ?? []).some((s) => s.code === "RATE_LIMITED") || a.pages.some(inconclusive);
    const evidenceInconclusive = refs.length > 0 && rows.every(inconclusive) && audits.every(auditInconclusive);
    const bot = /^crawler:(?:robots|cdn):(.+)$/.exec(f.dedupeKey)?.[1];
    const recheckedOk = Boolean(basis) && (
      (f.dedupeKey === "entity:llms" && basis!.full) ||
      (bot ? basis!.bots.has(bot) : f.targetUrl ? basis!.pages.has(f.targetUrl) : false)
    );
    if (!evidenceInconclusive && !recheckedOk) continue;
    await prisma.fix.update({ where: { id: f.id }, data: { status: "DISMISSED", payload: { ...(f.payload as object), autoRetired: true } } });
    await prisma.fixEvent.create({
      data: { fixId: f.id, actor: "system", fromStatus: "DRAFT", toStatus: "DISMISSED",
        note: evidenceInconclusive ? "Not a real finding: the site was rate-limiting our checker" : "Evidence no longer holds (re-checked)" },
    });
  }
}

/** Drafts nobody has touched whose evidence is gone are dismissed with a note (and revived if it returns). */
async function retireStale(companyId: string, inFamily: (k: string) => boolean, keep: Set<string>) {
  const drafts = await prisma.fix.findMany({
    where: { companyId, status: "DRAFT" },
    select: { id: true, dedupeKey: true, payload: true, events: { select: { actor: true } } },
  });
  for (const f of drafts) {
    if (!inFamily(f.dedupeKey) || keep.has(f.dedupeKey) || f.events.some((e) => e.actor !== "system")) continue;
    await prisma.fix.update({ where: { id: f.id }, data: { status: "DISMISSED", payload: { ...(f.payload as object), autoRetired: true } } });
    await prisma.fixEvent.create({ data: { fixId: f.id, actor: "system", fromStatus: "DRAFT", toStatus: "DISMISSED", note: "Evidence no longer holds (re-checked)" } });
  }
}
