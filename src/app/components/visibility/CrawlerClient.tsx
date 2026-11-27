"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, btnPrimary, input } from "./ui";
import { SkeletonRows } from "@/app/components/common/Skeleton";

export type CrawlerPage = {
  id: string; url: string; bot: string; robotsAllowed: boolean; robotsRule: string | null; robotsLine: number | null; httpStatus: number | null;
  blockedBy: string | null; rawChars: number; renderedChars: number; readableRatio: number; missingFacts: string[]; jsonLdTypes: string[];
  verdict: string; issues: Array<{ code: string; detail: string }>; rawExcerpt: string | null; renderedExcerpt: string | null; missingSections?: string[] | null;
};
export type CrawlerAuditT = { id: string; domain: string; status: string; error?: string | null; createdAt: string; siteIssues?: Array<{ code: string; detail: string }> | null; pages?: CrawlerPage[] };

const BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "PerplexityBot"];
const tone = (v: string) => (v === "PASS" ? "good" : v === "WARN" ? "warn" : v === "UNKNOWN" ? "neutral" : "bad") as "good" | "warn" | "bad" | "neutral";
const verdictLabel = (v: string) => (v === "UNKNOWN" ? "inconclusive" : v.toLowerCase());
const path = (u: string) => { try { const x = new URL(u); return (x.pathname || "/") + x.search; } catch { return u; } };

/** Bot × page grid and a side-by-side Bot view / Human view for the selected page. */
export function CrawlerReport({ audit }: { audit: CrawlerAuditT }) {
  const pages = useMemo(() => audit.pages ?? [], [audit.pages]);
  const urls = useMemo(() => [...new Set(pages.map((p) => p.url))], [pages]);
  const bots = useMemo(() => BOTS.filter((b) => pages.some((p) => p.bot === b)), [pages]);
  const worst = useMemo(() => [...pages].filter((p) => p.bot === "GPTBot").sort((a, b) => a.readableRatio - b.readableRatio)[0], [pages]);
  const [selId, setSelId] = useState<string | null>(null);
  const sel = pages.find((p) => p.id === selId) ?? worst ?? null;
  const setSel = (p: CrawlerPage) => setSelId(p.id);
  if (!pages.length) return null;
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-3">
        <table className="w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="px-2 py-1.5 font-medium">Page</th>{bots.map((b) => <th key={b} className="px-2 py-1.5 text-center font-medium">{b}</th>)}</tr></thead>
          <tbody className="divide-y divide-[var(--glass-border)]">
            {urls.map((u) => (
              <tr key={u}>
                <td className="max-w-[260px] truncate px-2 py-1.5 font-mono text-xs">{path(u)}</td>
                {bots.map((b) => {
                  const p = pages.find((x) => x.url === u && x.bot === b);
                  return <td key={b} className="px-1 py-1 text-center">{p ? (
                    <button onClick={() => setSel(p)} className="w-full" data-testid="crawler-cell" title={p.issues.map((i) => i.detail).join("\n")}>
                      <Badge tone={tone(p.verdict)}>{p.verdict === "UNKNOWN" ? "? rate-limited" : <>{p.verdict === "PASS" ? "✓" : p.verdict === "WARN" ? "!" : "✗"} {p.blockedBy ? p.blockedBy : !p.robotsAllowed ? "robots" : `${Math.round(p.readableRatio * 100)}%`}</>}</Badge>
                    </button>
                  ) : "—"}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sel ? (
        <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4" data-testid="bot-view">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm">{path(sel.url)}</span><Badge>{sel.bot}</Badge><Badge tone={tone(sel.verdict)}>{verdictLabel(sel.verdict)}</Badge>
            <span className="text-xs text-muted-foreground">{Math.round(sel.readableRatio * 100)}% of the text is readable without JavaScript · HTTP {sel.httpStatus ?? "—"}</span>
          </div>
          {sel.issues.length ? <ul className="mt-2 space-y-0.5 text-xs">{sel.issues.map((i, k) => <li key={k}><b>{i.code.replace(/_/g, " ").toLowerCase()}:</b> {i.detail}</li>)}</ul> : null}
          {!sel.robotsAllowed && sel.robotsRule ? <p className="mt-1 text-xs">robots.txt: <code>{sel.robotsRule}</code>{sel.robotsLine ? ` (line ${sel.robotsLine})` : ""}</p> : null}
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div><p className="mb-1 text-xs font-medium text-muted-foreground">Bot view (raw HTML, no JavaScript)</p><pre className="h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-background/70 p-3 text-xs">{sel.rawExcerpt?.trim() || "(empty)"}</pre></div>
            <div><p className="mb-1 text-xs font-medium text-muted-foreground">Human view (rendered)</p><pre className="h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-background/70 p-3 text-xs">{sel.renderedExcerpt?.trim() || "(not rendered)"}</pre></div>
          </div>
          {sel.missingFacts.length ? <p className="mt-2 text-xs"><Badge tone="bad">Only visible after JavaScript</Badge> {sel.missingFacts.join(", ")}</p> : null}
          <p className="mt-2 text-xs text-muted-foreground">JSON-LD: {sel.jsonLdTypes.length ? sel.jsonLdTypes.join(", ") : "none"}</p>
        </div>
      ) : null}
      <p className="text-[11px] text-muted-foreground">Simulated with each bot&apos;s user agent from Immortel&apos;s servers. Your CDN may treat the real bot (verified by IP) differently.</p>
    </div>
  );
}

export function CrawlerClient({ initial, defaultDomain }: { initial: CrawlerAuditT | null; defaultDomain: string }) {
  const [audit, setAudit] = useState<CrawlerAuditT | null>(initial);
  const [domain, setDomain] = useState(defaultDomain);
  const [error, setError] = useState<string | null>(null);
  const running = audit && (audit.status === "RUNNING" || audit.status === "QUEUED");
  const poll = useCallback(async (id: string) => {
    const d = await fetch(`/api/visibility/crawler/${id}`).then((r) => r.json());
    setAudit(d.audit);
    return d.audit?.status;
  }, []);
  useEffect(() => {
    if (!running || !audit) return;
    const t = setInterval(async () => { const s = await poll(audit.id); if (s !== "RUNNING" && s !== "QUEUED") clearInterval(t); }, 4000);
    return () => clearInterval(t);
  }, [running, audit, poll]);
  async function start() {
    setError(null);
    const res = await fetch("/api/visibility/crawler", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domain }) });
    const d = await res.json();
    if (!res.ok) return setError(d.error);
    setAudit({ ...d.audit, pages: [] });
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${input} max-w-xs`} value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="yourbrand.com" aria-label="Domain" />
        <button className={btnPrimary} onClick={start} disabled={!!running} data-testid="run-crawler">{running ? "Checking pages…" : "Run crawler check"}</button>
        {audit ? <span className="text-xs text-muted-foreground">Last check {new Date(audit.createdAt).toLocaleString("en-IN")} · {audit.status.toLowerCase()}</span> : null}
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {audit?.status === "FAILED" ? <p className="text-sm text-red-600">The check failed: {audit.error}</p> : null}
      {running ? (
        <>
          <p className="text-sm text-muted-foreground" role="status">Fetching pages as GPTBot, ClaudeBot and PerplexityBot and rendering them in a browser. This takes about a minute.</p>
          <SkeletonRows rows={5} cols={4} />
        </>
      ) : null}
      {audit?.siteIssues?.length ? <div className="flex flex-wrap gap-1.5">{audit.siteIssues.map((i) => <Badge key={i.code} tone="warn">{i.detail}</Badge>)}</div> : null}
      {audit?.status === "DONE" ? <CrawlerReport audit={audit} /> : null}
    </div>
  );
}
