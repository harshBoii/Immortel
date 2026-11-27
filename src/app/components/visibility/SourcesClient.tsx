"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, btn, input } from "./ui";
import { SkeletonRows } from "@/app/components/common/Skeleton";

type Row = {
  normalizedUrl: string; domain: string; title: string | null; kind: string; kindReliable: boolean; cited: number; engines: string[]; prompts: number; promptValue: number;
  isOwn: boolean; competitorName: string | null; brandPresent: boolean | null; competitorsPresent: string[]; lastCheckedAt: string | null;
  pitchStatus: string; contactNote: string | null; wrongFactKeys: string[]; pitchScore: number;
};
const TABS = [["map", "Source map"], ["pitch", "Pitch list"], ["own", "Your pages"]] as const;
const STATUSES = ["not_started", "contacted", "placed", "declined", "correction_requested"];
const LABEL: Record<string, string> = { CHATGPT: "ChatGPT", PERPLEXITY: "Perplexity", GEMINI: "Gemini", CLAUDE: "Claude" };

export function SourcesClient() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("map");
  const [engine, setEngine] = useState("");
  const [kind, setKind] = useState("");
  // Rows are tagged with the filter they were loaded for; a filter change shows the skeleton until its data lands.
  const filterKey = new URLSearchParams({ ...(engine ? { engine } : {}), ...(kind ? { kind } : {}) }).toString();
  const [loaded, setLoaded] = useState<{ key: string; rows: Row[] } | null>(null);
  const rows = loaded && loaded.key === filterKey ? loaded.rows : null;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const d = await fetch(`/api/visibility/sources?${filterKey}`).then((r) => r.json());
    setLoaded({ key: filterKey, rows: d.rows ?? [] });
  }, [filterKey]);
  useEffect(() => {
    let live = true;
    fetch(`/api/visibility/sources?${filterKey}`).then((r) => r.json()).then((d) => { if (live) setLoaded({ key: filterKey, rows: d.rows ?? [] }); });
    return () => { live = false; };
  }, [filterKey]);
  const shown = useMemo(() => {
    if (!rows) return [];
    if (tab === "own") return rows.filter((r) => r.isOwn);
    if (tab === "pitch") return rows.filter((r) => r.pitchScore > 0).sort((a, b) => b.pitchScore - a.pitchScore || b.cited - a.cited);
    return rows;
  }, [rows, tab]);
  // Only offer types we know reliably, and engines that actually have answers.
  const kinds = useMemo(() => [...new Set((rows ?? []).filter((r) => r.kindReliable).map((r) => r.kind))].sort(), [rows]);
  const engineOptions = useMemo(() => [...new Set([...(rows ?? []).flatMap((r) => r.engines), ...(engine ? [engine] : [])])], [rows, engine]);

  async function update(url: string, data: Record<string, string>) {
    await fetch("/api/visibility/sources", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ normalizedUrl: url, ...data }) });
    load();
  }
  async function checkPresence() {
    setBusy(true);
    setMsg("Checking cited pages for your brand and competitors…");
    const urls = shown.filter((r) => !r.isOwn && !r.competitorName).slice(0, 30).map((r) => r.normalizedUrl);
    const res = await fetch("/api/visibility/sources/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ urls }) });
    const d = await res.json();
    setBusy(false);
    setMsg(res.ok ? `Checked ${d.checked} pages.` : d.error);
    load();
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {TABS.map(([v, l]) => <button key={v} onClick={() => setTab(v)} className={`rounded-full border px-3 py-1 text-xs ${tab === v ? "border-primary bg-primary/10" : "border-[var(--glass-border)] text-muted-foreground"}`} data-testid={`tab-${v}`}>{l}</button>)}
        <select className={`${input} w-auto py-1 text-xs`} value={engine} onChange={(e) => setEngine(e.target.value)} aria-label="Engine"><option value="">All engines</option>{engineOptions.map((k) => <option key={k} value={k}>{LABEL[k] ?? k}</option>)}</select>
        <select className={`${input} w-auto py-1 text-xs`} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type"><option value="">All types</option>{kinds.map((k) => <option key={k} value={k}>{k.toLowerCase()}</option>)}</select>
        <div className="ml-auto flex gap-2">
          <button className={btn} onClick={checkPresence} disabled={busy}>{busy ? "Checking…" : "Check presence now"}</button>
          <a className={btn} href={`/api/visibility/sources/export${tab === "pitch" ? "?pitch=1" : ""}`}>Export CSV</a>
        </div>
      </div>
      {msg ? <p className="mb-2 text-xs text-muted-foreground" role="status">{msg}</p> : null}
      {tab === "pitch" ? <p className="mb-2 text-xs text-muted-foreground">News and editorial articles that engines cite for your prompts and that don&apos;t mention you yet (checked on the page), ranked by how often engines cite them (citations × engines × prompts). Only articles from publishers we can identify reliably are listed; review sites, directories and other pages stay in the source map. Nothing is sent automatically.</p> : null}
      {!rows ? <SkeletonRows rows={8} cols={5} /> : !shown.length ? <p className="rounded-xl border border-dashed border-[var(--glass-border)] p-6 text-center text-sm text-muted-foreground">No sources yet. Sources appear after a measurement run.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead><tr className="border-b border-[var(--glass-border)] text-left text-xs text-muted-foreground">
              <th className="px-2 py-2 font-medium">Source</th><th className="px-2 py-2 font-medium">Type</th><th className="px-2 py-2 font-medium">Cited</th><th className="px-2 py-2 font-medium">Engines</th>
              <th className="px-2 py-2 font-medium">You</th><th className="px-2 py-2 font-medium">Rivals there</th>{tab === "pitch" ? <><th className="px-2 py-2 font-medium">Score</th><th className="px-2 py-2 font-medium">Status</th></> : null}
            </tr></thead>
            <tbody className="divide-y divide-[var(--glass-border)]">
              {shown.map((r) => (
                <tr key={r.normalizedUrl} data-testid="source-row">
                  <td className="max-w-[320px] px-2 py-2">
                    <a href={r.normalizedUrl} target="_blank" rel="noreferrer" className="block truncate font-medium hover:underline">{r.title || r.normalizedUrl.replace(/^https?:\/\//, "")}</a>
                    <span className="text-xs text-muted-foreground">{r.domain} · {r.prompts} prompt{r.prompts === 1 ? "" : "s"}</span>
                    {r.wrongFactKeys.length ? <div><Badge tone="bad">wrong fact: {r.wrongFactKeys.join(", ")}</Badge></div> : null}
                  </td>
                  <td className="px-2 py-2">{r.kindReliable ? <Badge tone={r.kind === "OWN" ? "good" : r.kind === "COMPETITOR" ? "warn" : "neutral"}>{r.kind.toLowerCase()}</Badge> : <span className="text-xs text-muted-foreground" title="We can't tell this site's type reliably">—</span>}</td>
                  <td className="px-2 py-2 tabular-nums">{r.cited}</td>
                  <td className="px-2 py-2 text-xs">{r.engines.map((e) => LABEL[e] ?? e).join(", ")}</td>
                  <td className="px-2 py-2">{r.isOwn ? "—" : r.brandPresent == null ? <span className="text-xs text-muted-foreground">unchecked</span> : r.brandPresent ? <Badge tone="good">✓ present</Badge> : <Badge tone="bad">✗ absent</Badge>}</td>
                  <td className="px-2 py-2 text-xs">{r.competitorName ? `${r.competitorName} (their site)` : r.competitorsPresent.join(", ") || "—"}</td>
                  {tab === "pitch" ? <>
                    <td className="px-2 py-2 tabular-nums">{r.pitchScore || "—"}</td>
                    <td className="px-2 py-2">
                      <select className={`${input} w-auto py-1 text-xs`} value={r.pitchStatus} onChange={(e) => update(r.normalizedUrl, { pitchStatus: e.target.value })} aria-label="Pitch status">
                        {STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
                      </select>
                      <input className={`${input} mt-1 py-1 text-xs`} defaultValue={r.contactNote ?? ""} placeholder="Owner / contact (optional)" onBlur={(e) => e.target.value !== (r.contactNote ?? "") && update(r.normalizedUrl, { contactNote: e.target.value })} />
                    </td>
                  </> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
