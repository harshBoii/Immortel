"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, btn, btnPrimary, input } from "./ui";
import { Skeleton } from "@/app/components/common/Skeleton";

type Fact = {
  id: string; key: string; label: string; value: string; unit: string | null; validFrom: string; validTo: string | null;
  origin: string; confirmed: boolean; severity: string; sourceUrl: string | null; sourceQuote: string | null;
};
type SeedResult = { created: number; fromWebsite: number; fromProfile: number; website: string | null; pagesRead: Array<{ url: string; rendered: boolean }>; siteError: string | null; error?: string };

const ORIGIN_LABEL: Record<string, string> = { WEBSITE: "From your website", SEEDED: "From your profile", SHOP: "From your shop", USER: "Added by you" };
const pathOf = (u: string) => { try { const x = new URL(u); return `${x.hostname}${x.pathname === "/" ? "" : x.pathname}`; } catch { return u; } };

export function FactsClient() {
  const [facts, setFacts] = useState<Fact[] | null>(null); // null = still loading
  const [form, setForm] = useState({ key: "", label: "", value: "", unit: "", severity: "NORMAL" });
  const [msg, setMsg] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const load = useCallback(async () => setFacts((await fetch("/api/visibility/facts").then((r) => r.json())).facts ?? []), []);
  useEffect(() => { let live = true; fetch("/api/visibility/facts").then((r) => r.json()).then((d) => { if (live) setFacts(d.facts ?? []); }); return () => { live = false; }; }, []);
  const current = (facts ?? []).filter((f) => !f.validTo);
  const past = (key: string) => (facts ?? []).filter((f) => f.key === key && f.validTo);
  const toReview = current.filter((f) => !f.confirmed).length;

  async function save() {
    const res = await fetch("/api/visibility/facts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const d = await res.json();
    if (!res.ok) return setMsg(d.error);
    setForm({ key: "", label: "", value: "", unit: "", severity: "NORMAL" });
    setMsg("Saved. If this key had a value before, it's kept as an old value so engines quoting it are flagged as outdated.");
    load();
  }
  async function patch(id: string, data: Record<string, unknown>) {
    await fetch(`/api/visibility/facts/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    load();
  }
  async function dismiss(id: string) {
    await fetch(`/api/visibility/facts/${id}`, { method: "DELETE" });
    load();
  }
  async function readWebsite() {
    setReading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/visibility/facts/seed", { method: "POST" });
      const d: SeedResult = await res.json();
      if (!res.ok) return setMsg(d.error ?? "Couldn't suggest facts");
      const parts: string[] = [];
      if (d.website) {
        parts.push(d.siteError
          ? `Couldn't read ${pathOf(d.website)} (${d.siteError}).`
          : `Read ${d.pagesRead.length} page${d.pagesRead.length === 1 ? "" : "s"} on ${pathOf(d.website)} and found ${d.fromWebsite} fact${d.fromWebsite === 1 ? "" : "s"} to review.`);
      } else {
        parts.push("Add your website in Data Mine to get facts from it.");
      }
      if (d.fromProfile) parts.push(`${d.fromProfile} more from your company profile.`);
      if (!d.created) parts.push("Nothing new. Facts you confirmed or edited are never overwritten.");
      else parts.push("Check each one against your site, then confirm.");
      setMsg(parts.join(" "));
      load();
    } finally {
      setReading(false);
    }
  }

  async function recheck() {
    setRechecking(true);
    setMsg(null);
    try {
      const res = await fetch("/api/visibility/facts/recheck", { method: "POST" });
      const d = await res.json();
      if (!res.ok) return setMsg(d.error ?? "Couldn't re-check answers");
      setMsg(d.answers ? `Re-checked ${d.answers} answers from the last 28 days against your confirmed facts. Wrong-fact flags and the fix queue are up to date.` : "No answers to re-check yet. Run a measurement first.");
    } finally {
      setRechecking(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">Get facts from your website</p>
          <p className="mt-0.5 text-xs text-muted-foreground">We open your pricing, about and FAQ pages in a browser and suggest prices, free plan, trial and company details — each with the exact sentence it came from. Nothing is used until you confirm it.</p>
        </div>
        <button className={btnPrimary} onClick={readWebsite} disabled={reading} data-testid="facts-from-website">
          {reading ? "Reading your website… (about a minute)" : current.length ? "Check my website again" : "Read my website"}
        </button>
      </div>
      {msg ? <p className="text-xs text-foreground/80" role="status">{msg}</p> : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead><tr className="border-b border-[var(--glass-border)] text-left text-xs text-muted-foreground"><th className="px-2 py-2 font-medium">Fact</th><th className="px-2 py-2 font-medium">True value</th><th className="px-2 py-2 font-medium">Old values</th><th className="px-2 py-2 font-medium">If wrong</th><th className="px-2 py-2 font-medium">Status{toReview ? ` · ${toReview} to review` : ""}</th></tr></thead>
          <tbody className="divide-y divide-[var(--glass-border)]" aria-busy={facts === null || undefined}>
            {facts === null ? Array.from({ length: 4 }, (_, i) => (
              <tr key={`sk${i}`}>
                <td className="px-2 py-3"><Skeleton className="h-3.5 w-36" /></td>
                <td className="px-2 py-3"><Skeleton className="h-3.5 w-24" /><Skeleton className="mt-1.5 h-2.5 w-16" /></td>
                <td className="px-2 py-3"><Skeleton className="h-3 w-12" /></td>
                <td className="px-2 py-3"><Skeleton className="h-7 w-20 rounded-lg" /></td>
                <td className="px-2 py-3"><Skeleton className="h-5 w-20 rounded-full" /></td>
              </tr>
            )) : !current.length ? (
              <tr><td colSpan={5} className="px-2 py-8 text-center text-sm text-muted-foreground">No brand facts yet. Use “Read my website”, or add one yourself below.</td></tr>
            ) : current.map((f) => (
              <tr key={f.id} className={f.confirmed ? "" : "bg-amber-500/[0.04]"} data-testid="fact-row">
                <td className="px-2 py-2 align-top"><span className="font-medium">{f.label}</span><span className="ml-1 font-mono text-[11px] text-muted-foreground">{f.key}</span></td>
                <td className="px-2 py-2 align-top">
                  {editing?.id === f.id ? (
                    <div className="flex gap-1">
                      <input className={`${input} py-1`} value={editing.value} onChange={(e) => setEditing({ id: f.id, value: e.target.value })} aria-label="Correct value" autoFocus />
                      <button className={btnPrimary} onClick={async () => { await patch(f.id, { value: editing.value }); setEditing(null); }} disabled={!editing.value.trim()}>Save</button>
                      <button className={btn} onClick={() => setEditing(null)}>Cancel</button>
                    </div>
                  ) : <span>{f.value}{f.unit ? ` ${f.unit}` : ""}</span>}
                  {f.sourceQuote ? (
                    <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                      “{f.sourceQuote}”{f.sourceUrl ? <> — <a className="underline-offset-2 hover:underline" href={f.sourceUrl} target="_blank" rel="noreferrer">{pathOf(f.sourceUrl)}</a></> : null}
                    </p>
                  ) : null}
                  <div className="mt-0.5 text-[11px] text-muted-foreground">{ORIGIN_LABEL[f.origin] ?? f.origin}{f.confirmed ? ` · since ${new Date(f.validFrom).toLocaleDateString("en-IN")}` : ""}</div>
                </td>
                <td className="px-2 py-2 align-top text-xs text-muted-foreground">{past(f.key).map((p) => p.value).join(", ") || "—"}</td>
                <td className="px-2 py-2 align-top"><select className={`${input} w-auto min-w-[96px] py-1 text-xs`} value={f.severity} onChange={(e) => patch(f.id, { severity: e.target.value })} aria-label="Severity"><option value="URGENT">Urgent</option><option value="HIGH">High</option><option value="NORMAL">Normal</option></select></td>
                <td className="px-2 py-2 align-top">
                  {f.confirmed ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="good">Confirmed</Badge>
                      <button className="text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" onClick={() => { if (confirm(`Remove “${f.label}”? It will no longer be used to check answers.`)) dismiss(f.id); }}>Remove</button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      <button className={btnPrimary} onClick={() => patch(f.id, { confirmed: true })} data-testid="fact-confirm">Confirm</button>
                      <button className={btn} onClick={() => setEditing({ id: f.id, value: f.value })}>Edit</button>
                      <button className={btn} onClick={() => dismiss(f.id)}>Dismiss</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-3">
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">Confirmed or changed facts after a run? Re-check past answers so wrong-fact flags and fixes use your current facts.</p>
        <button className={btn} onClick={recheck} disabled={rechecking} data-testid="recheck-answers">{rechecking ? "Re-checking answers… (about a minute)" : "Re-check past answers"}</button>
      </div>

      <details className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-3">
        <summary className="cursor-pointer text-sm font-medium text-foreground">Add a fact yourself</summary>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-6">
          <input className={input} placeholder="key (e.g. starting_price)" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} aria-label="Key" />
          <input className={`${input} sm:col-span-2`} placeholder="Label (e.g. Starting price)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} aria-label="Label" />
          <input className={input} placeholder="Value (e.g. ₹1,299/mo)" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} aria-label="Value" />
          <select className={input} value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} aria-label="Severity"><option value="URGENT">Urgent if wrong</option><option value="HIGH">High</option><option value="NORMAL">Normal</option></select>
          <button className={btnPrimary} onClick={save} disabled={!form.key || !form.value}>Save fact</button>
        </div>
      </details>
      <p className="text-[11px] text-muted-foreground">Only confirmed facts are used to flag wrong answers and to correct engines in the Ask AI widget. Changing a confirmed value keeps the old one, so engines still quoting it are flagged as outdated.</p>
    </div>
  );
}
