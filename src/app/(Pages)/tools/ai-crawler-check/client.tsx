"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CrawlerReport, type CrawlerAuditT, type CrawlerPage } from "@/app/components/visibility/CrawlerClient";
import { btnPrimary, input } from "@/app/components/visibility/ui";

type Resp = { audit: CrawlerAuditT; headline: { worst?: CrawlerPage; blockedBots: string[]; failing: number; checked: number } | null; pages: CrawlerPage[]; unlocked: boolean };

export function FreeCrawlerCheck() {
  const [domain, setDomain] = useState("");
  const [id, setId] = useState<string | null>(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("id")));
  const [data, setData] = useState<Resp | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!id) return;
    let stop = false;
    const tick = async () => {
      const d = (await fetch(`/api/public/crawler-check?id=${id}`).then((r) => r.json())) as Resp;
      if (stop) return;
      setData(d);
      if (d.audit && (d.audit.status === "RUNNING" || d.audit.status === "QUEUED")) setTimeout(tick, 3000);
    };
    tick();
    return () => { stop = true; };
  }, [id]);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setData(null);
    const res = await fetch("/api/public/crawler-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domain }) });
    const d = await res.json();
    if (!res.ok) return setError(d.error);
    setId(d.auditId);
    history.replaceState(null, "", `?id=${d.auditId}`);
  }
  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/public/crawler-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ auditId: id, email }) });
    if (res.ok) { setSent(true); const d = await fetch(`/api/public/crawler-check?id=${id}`).then((r) => r.json()); setData(d); }
    else setError((await res.json()).error);
  }

  const running = data?.audit && (data.audit.status === "RUNNING" || data.audit.status === "QUEUED");
  const h = data?.headline;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <p className="text-sm font-medium text-muted-foreground">Free tool by Immortel</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Can ChatGPT read your website?</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">We fetch your pages the way GPTBot, ClaudeBot and PerplexityBot do — without running JavaScript — and compare it with what a visitor sees.</p>
        <form onSubmit={start} className="mt-6 flex max-w-xl gap-2">
          <input className={input} placeholder="yourbrand.com" value={domain} onChange={(e) => setDomain(e.target.value)} aria-label="Website" data-testid="free-domain" />
          <button className={btnPrimary} disabled={!domain.trim() || !!running} data-testid="free-start">{running ? "Checking…" : "Check my site"}</button>
        </form>
        {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
        {running ? <p className="mt-6 text-sm text-muted-foreground">Checking up to 5 pages as three AI crawlers and rendering them in a browser. About a minute…</p> : null}
        {data?.audit?.status === "FAILED" ? <p className="mt-6 text-sm text-red-600">We couldn&apos;t check this site: {data.audit.error}</p> : null}
        {data?.audit?.status === "DONE" && h ? (
          <div className="mt-8 space-y-6">
            <div className={`rounded-2xl border p-5 ${!h.checked ? "border-amber-500/40 bg-amber-500/5" : h.failing ? "border-red-500/40 bg-red-500/5" : "border-emerald-500/40 bg-emerald-500/5"}`} data-testid="free-headline">
              {!h.checked ? (
                <p className="text-lg font-semibold">This site rate-limited our checker, so the results are inconclusive. That&apos;s about our checker, not GPTBot. Try again in an hour.</p>
              ) : h.worst && h.worst.readableRatio < 0.3 ? (
                <p className="text-lg font-semibold">GPTBot sees {Math.round(h.worst.readableRatio * 100)}% of <span className="font-mono">{new URL(h.worst.url).pathname}</span>.{h.worst.missingFacts.length ? ` ${h.worst.missingFacts.join(", ")} only appears after JavaScript.` : ""}</p>
              ) : <p className="text-lg font-semibold">{h.failing} of {h.checked} pages have problems for GPTBot.</p>}
              {h.blockedBots.length ? <p className="mt-1 text-sm">Blocked: {h.blockedBots.join(", ")}</p> : null}
              <p className="mt-1 text-xs text-muted-foreground">Simulated with each bot&apos;s user agent from our servers; your CDN may treat the real bot differently.</p>
            </div>
            <CrawlerReport audit={{ ...data.audit, pages: data.pages }} />
            {!data.unlocked ? (
              <form onSubmit={unlock} className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass)] p-5">
                <p className="font-semibold">Get the full report (all bots, full page text) by email</p>
                <div className="mt-3 flex max-w-md gap-2">
                  <input className={input} type="email" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
                  <button className={btnPrimary} disabled={!email}>Send report</button>
                </div>
              </form>
            ) : sent ? <p className="text-sm text-muted-foreground">Report sent. The full report is shown above.</p> : null}
            <div className="rounded-2xl border border-[var(--glass-border)] p-5">
              <p className="font-semibold">Fix it and track what AI says about you</p>
              <p className="mt-1 text-sm text-muted-foreground">Immortel tracks real ChatGPT, Perplexity and Gemini answers about your brand, shows which sources they rely on, and gives you a weekly fix queue.</p>
              <Link href="/register" className={`${btnPrimary} mt-3`}>Start free</Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
