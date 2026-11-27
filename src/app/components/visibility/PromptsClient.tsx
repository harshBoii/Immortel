"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, btn, btnPrimary, input } from "./ui";
import { Skeleton } from "@/app/components/common/Skeleton";
import { Pencil } from "lucide-react";

type Suggestion = { query: string; set: string; reason: string; footer: boolean; pick: boolean };
type P = { id: string; query: string; isActive: boolean; isFooter: boolean; currentVersion: number; source: string; promptSet: { name: string } | null; revenue: { estimatedRevenue: number | null } | null };

export function PromptsClient({ engines, samples }: { engines: number; samples: number }) {
  const [list, setPrompts] = useState<P[] | null>(null); // null = still loading
  const prompts = useMemo(() => list ?? [], [list]);
  const [setFilter, setSetFilter] = useState("");
  const [q, setQ] = useState("");
  const [newSet, setNewSet] = useState("Category");
  const [footer, setFooter] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<Array<{ row: number; error: string }>>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => setPrompts((await fetch("/api/visibility/prompts").then((r) => r.json())).prompts ?? []), []);
  useEffect(() => { let live = true; fetch("/api/visibility/prompts").then((r) => r.json()).then((d) => { if (live) setPrompts(d.prompts ?? []); }); return () => { live = false; }; }, []);
  const sets = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of prompts) m.set(p.promptSet?.name ?? "No set", (m.get(p.promptSet?.name ?? "No set") ?? 0) + 1);
    return [...m.entries()];
  }, [prompts]);
  const shown = prompts.filter((p) => !setFilter || (p.promptSet?.name ?? "No set") === setFilter);
  const active = prompts.filter((p) => p.isActive).length;

  async function patch(id: string, data: Record<string, unknown>) {
    const res = await fetch("/api/visibility/prompts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...data }) });
    if (!res.ok) setMsg((await res.json()).error);
    load();
  }
  async function add() {
    const res = await fetch("/api/visibility/prompts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: q, set: newSet, isFooter: footer }) });
    const d = await res.json();
    if (!res.ok) return setMsg(d.error);
    setQ("");
    setMsg(null);
    load();
  }
  async function suggest() {
    setSuggesting(true);
    setMsg(null);
    try {
      const res = await fetch("/api/visibility/prompts/suggest", { method: "POST" });
      const d = await res.json();
      if (!res.ok) return setMsg(d.error ?? "Couldn't suggest prompts");
      setSuggestions((d.prompts ?? []).map((p: Omit<Suggestion, "pick">) => ({ ...p, pick: true })));
      if (!d.competitors?.length) setMsg("Tip: add your competitors in Data Mine first — comparison questions use them.");
    } finally {
      setSuggesting(false);
    }
  }
  async function addPicked() {
    const picked = (suggestions ?? []).filter((s) => s.pick);
    setAdding(true);
    let added = 0;
    for (const s of picked) {
      const res = await fetch("/api/visibility/prompts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: s.query, set: s.set, isFooter: s.footer, reason: s.reason, source: "SUGGESTED" }) });
      if (res.ok) added++;
    }
    setAdding(false);
    setSuggestions(null);
    setMsg(`Added ${added} prompt${added === 1 ? "" : "s"}. They're measured on the next run.`);
    load();
  }
  async function importCsv(file: File) {
    const res = await fetch("/api/visibility/prompts/import", { method: "POST", body: await file.text() });
    const d = await res.json();
    if (!res.ok) return setMsg(d.error);
    setImportErrors(d.errors ?? []);
    setMsg(`Imported ${d.created} prompts${d.errors?.length ? `, ${d.errors.length} rows skipped` : ""}.`);
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {list === null ? <><Skeleton className="h-6 w-16 rounded-full" /><Skeleton className="h-6 w-24 rounded-full" /><Skeleton className="h-6 w-20 rounded-full" /></> : <>
        <button onClick={() => setSetFilter("")} className={`rounded-full border px-2.5 py-0.5 text-xs ${!setFilter ? "border-primary bg-primary/10" : "border-[var(--glass-border)] text-muted-foreground"}`}>All {prompts.length}</button>
        {sets.map(([s, n]) => <button key={s} onClick={() => setSetFilter(s)} className={`rounded-full border px-2.5 py-0.5 text-xs ${setFilter === s ? "border-primary bg-primary/10" : "border-[var(--glass-border)] text-muted-foreground"}`}>{s} {n}</button>)}
        <span className="ml-auto text-xs text-muted-foreground">Weekly run budget: {active} prompts × {engines} engines × {samples} samples = <b>{active * engines * samples}</b> answers</span>
        </>}
      </div>
      <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-3">
        <input className={`${input} min-w-[260px] flex-1`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add a question buyers ask, e.g. best GST billing app for kirana stores" aria-label="New prompt" />
        <select className={`${input} w-auto`} value={newSet} onChange={(e) => setNewSet(e.target.value)} aria-label="Prompt set">{["Brand", "Category", "Comparison", "Local", "Competitor"].map((s) => <option key={s}>{s}</option>)}</select>
        <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={footer} onChange={(e) => setFooter(e.target.checked)} /> Footer question</label>
        <button className={btnPrimary} onClick={add} disabled={q.trim().length < 5}>Add prompt</button>
        <label className={`${btn} cursor-pointer`}>Import CSV<input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && importCsv(e.target.files[0])} /></label>
        <a className={btn} href="/api/visibility/prompts/export">Export CSV</a>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className={suggestions ? btn : btnPrimary} onClick={suggest} disabled={suggesting} data-testid="suggest-prompts">
          {suggesting ? "Writing suggestions…" : suggestions ? "Suggest again" : "Suggest prompts"}
        </button>
        <span className="text-xs text-muted-foreground">Questions buyers ask AI in your category, from your company profile and competitors. You choose which to track.</span>
      </div>
      {suggestions ? (
        <div className="rounded-xl border border-primary/30 bg-primary/[0.03] p-3" data-testid="prompt-suggestions">
          {!suggestions.length ? <p className="text-sm text-muted-foreground">No new suggestions — your list already covers them.</p> : (
            <ul className="divide-y divide-[var(--glass-border)]">
              {suggestions.map((s, i) => (
                <li key={s.query} className="flex items-start gap-2 py-2">
                  <input type="checkbox" className="mt-1" checked={s.pick} onChange={(e) => setSuggestions((cur) => cur!.map((x, j) => (j === i ? { ...x, pick: e.target.checked } : x)))} aria-label={`Track: ${s.query}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-foreground">{s.query}</p>
                    {s.reason ? <p className="text-[11px] text-muted-foreground">{s.reason}</p> : null}
                  </div>
                  <Badge>{s.set}</Badge>
                  <label className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground"><input type="checkbox" checked={s.footer} onChange={(e) => setSuggestions((cur) => cur!.map((x, j) => (j === i ? { ...x, footer: e.target.checked } : x)))} /> Footer</label>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button className={btnPrimary} onClick={addPicked} disabled={adding || !suggestions.some((s) => s.pick)} data-testid="add-suggested">
              {adding ? "Adding…" : `Add ${suggestions.filter((s) => s.pick).length} prompts`}
            </button>
            <button className={btn} onClick={() => setSuggestions(null)}>Close</button>
            <span className="text-[11px] text-muted-foreground">Each prompt costs {engines * samples} answers per weekly run.</span>
          </div>
        </div>
      ) : null}
      {msg ? <p className="text-xs text-foreground/80" role="status">{msg}</p> : null}
      {importErrors.length ? <ul className="max-h-32 overflow-auto rounded-lg bg-red-500/5 p-2 text-xs text-red-700">{importErrors.map((e) => <li key={e.row}>Row {e.row}: {e.error}</li>)}</ul> : null}
      <p className="text-xs text-muted-foreground">Editing a prompt creates a new version. Past results keep their original version, so trends stay comparable.</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead><tr className="border-b border-[var(--glass-border)] text-left text-xs text-muted-foreground"><th className="px-2 py-2 font-medium">Prompt</th><th className="px-2 py-2 font-medium">Set</th><th className="px-2 py-2 font-medium">Version</th><th className="px-2 py-2 font-medium">Footer</th><th className="px-2 py-2 font-medium">Status</th></tr></thead>
          <tbody className="divide-y divide-[var(--glass-border)]" aria-busy={list === null || undefined}>
            {list === null ? Array.from({ length: 6 }, (_, i) => (
              <tr key={`sk${i}`}>
                <td className="px-2 py-3"><Skeleton className={`h-3.5 ${i % 2 ? "w-3/5" : "w-4/5"}`} /></td>
                <td className="px-2 py-3"><Skeleton className="h-5 w-20 rounded-full" /></td>
                <td className="px-2 py-3"><Skeleton className="h-3.5 w-6" /></td>
                <td className="px-2 py-3"><Skeleton className="h-4 w-4" /></td>
                <td className="px-2 py-3"><Skeleton className="h-3.5 w-12" /></td>
              </tr>
            )) : !shown.length ? (
              <tr><td colSpan={5} className="px-2 py-8 text-center text-sm text-muted-foreground">{prompts.length ? "No prompts in this set." : "No prompts yet. Use “Suggest prompts”, add your own above, or import a CSV."}</td></tr>
            ) : shown.map((p) => (
              <tr key={p.id} className={p.isActive ? "" : "opacity-50"}>
                <td className="px-2 py-2">
                  {editing === p.id ? (
                    <div className="flex gap-1">
                      <input className={input} value={editText} autoFocus onChange={(e) => setEditText(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setEditing(null); }} aria-label="Edit prompt" />
                      <button className={btnPrimary} disabled={editText.trim().length < 5 || editText.trim() === p.query} onClick={() => { patch(p.id, { query: editText.trim() }); setEditing(null); }}>Save</button>
                      <button className={btn} onClick={() => setEditing(null)}>Cancel</button>
                    </div>
                  ) : (
                    <div className="group flex items-start gap-1.5">
                      <span className="min-w-0 flex-1">{p.query}</span>
                      <button
                        type="button"
                        className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-[var(--glass)] hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                        onClick={() => { setEditing(p.id); setEditText(p.query); }}
                        aria-label={`Edit prompt: ${p.query}`}
                        title="Edit prompt"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </div>
                  )}
                </td>
                <td className="px-2 py-2"><Badge>{p.promptSet?.name ?? "—"}</Badge></td>
                <td className="px-2 py-2 tabular-nums">v{p.currentVersion}</td>
                <td className="px-2 py-2"><input type="checkbox" checked={p.isFooter} onChange={(e) => patch(p.id, { isFooter: e.target.checked })} aria-label="Footer question" /></td>
                <td className="px-2 py-2"><button className="text-xs underline-offset-2 hover:underline" onClick={() => patch(p.id, { isActive: !p.isActive })}>{p.isActive ? "Active" : "Paused"}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
