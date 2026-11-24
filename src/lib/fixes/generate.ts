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
  if (existing && !["DRAFT", "IN_REVIEW"].includes(existing.status)) return existing;
  const data = {
    type: f.type, title: f.title.slice(0, 500), impact: f.impact, confidence: f.confidence, effort: f.effort, priority,
    why: f.why, expectedEffect: f.expectedEffect ?? null, targetUrl: f.targetUrl ?? null, publishTarget: f.publishTarget,
    payload: (f.payload ?? {}) as object,
  };
  const fix = existing
    ? await prisma.fix.update({ where: { id: existing.id }, data: { ...data, payload: { ...(existing.payload as object), ...data.payload } } })
    : await prisma.fix.create({ data: { companyId, dedupeKey: f.dedupeKey, status: "DRAFT", ...data } });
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
export async function crawlerFixes(companyId: string): Promise<FixDraft[]> {
  const audit = await prisma.crawlerAudit.findFirst({
    where: { companyId, status: "DONE" }, orderBy: { createdAt: "desc" }, include: { pages: true },
  });
  if (!audit) return [];
  const out: FixDraft[] = [];
  const bots = [...new Set(audit.pages.map((p) => p.bot))];
  for (const bot of bots) {
    const rows = audit.pages.filter((p) => p.bot === bot);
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
    const blocked = rows.filter((p) => p.blockedBy);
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
  for (const p of audit.pages) byUrl.set(p.url, [...(byUrl.get(p.url) ?? []), p]);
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
    const key = /pricing|plans|product|features|faq|\/$/.test(new URL(url).pathname + "/") ;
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
  if (site.some((s) => s.code === "NO_LLMS_TXT")) {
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
    where: { companyId, origin: "SCHEDULED", status: "OK", executedAt: { gte: since } },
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
      type: "MISSING_CONTENT", title: `Answer block / FAQ for "${query.slice(0, 120)}"`, dedupeKey: `content:prompt:${promptId}`,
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
  const all = (await Promise.all([crawlerFixes, contentFixes, visitorFixes, factFixes, earnedMediaFixes, bountyFixes].map((g) => g(companyId).catch((e) => {
    console.error("[fixes] generator failed", e);
    return [] as FixDraft[];
  })))).flat();
  for (const f of all) await upsertFix(companyId, f);
  return all.length;
}
