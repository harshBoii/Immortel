"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, btn, btnPrimary, input } from "./ui";

type P = { id: string; query: string; isActive: boolean; isFooter: boolean; currentVersion: number; source: string; promptSet: { name: string } | null; revenue: { estimatedRevenue: number | null } | null };

export function PromptsClient({ engines, samples }: { engines: number; samples: number }) {
  const [prompts, setPrompts] = useState<P[]>([]);
  const [setFilter, setSetFilter] = useState("");
  const [q, setQ] = useState("");
  const [newSet, setNewSet] = useState("Category");
  const [footer, setFooter] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<Array<{ row: number; error: string }>>([]);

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
        <button onClick={() => setSetFilter("")} className={`rounded-full border px-2.5 py-0.5 text-xs ${!setFilter ? "border-primary bg-primary/10" : "border-[var(--glass-border)] text-muted-foreground"}`}>All {prompts.length}</button>
        {sets.map(([s, n]) => <button key={s} onClick={() => setSetFilter(s)} className={`rounded-full border px-2.5 py-0.5 text-xs ${setFilter === s ? "border-primary bg-primary/10" : "border-[var(--glass-border)] text-muted-foreground"}`}>{s} {n}</button>)}
        <span className="ml-auto text-xs text-muted-foreground">Weekly run budget: {active} prompts × {engines} engines × {samples} samples = <b>{active * engines * samples}</b> answers</span>
      </div>
      <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-3">
        <input className={`${input} min-w-[260px] flex-1`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add a question buyers ask, e.g. best GST billing app for kirana stores" aria-label="New prompt" />
        <select className={`${input} w-auto`} value={newSet} onChange={(e) => setNewSet(e.target.value)} aria-label="Prompt set">{["Brand", "Category", "Comparison", "Local", "Competitor"].map((s) => <option key={s}>{s}</option>)}</select>
        <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={footer} onChange={(e) => setFooter(e.target.checked)} /> Footer question</label>
        <button className={btnPrimary} onClick={add} disabled={q.trim().length < 5}>Add prompt</button>
        <label className={`${btn} cursor-pointer`}>Import CSV<input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && importCsv(e.target.files[0])} /></label>
        <a className={btn} href="/api/visibility/prompts/export">Export CSV</a>
      </div>
      {msg ? <p className="text-xs text-foreground/80" role="status">{msg}</p> : null}
      {importErrors.length ? <ul className="max-h-32 overflow-auto rounded-lg bg-red-500/5 p-2 text-xs text-red-700">{importErrors.map((e) => <li key={e.row}>Row {e.row}: {e.error}</li>)}</ul> : null}
      <p className="text-xs text-muted-foreground">Editing a prompt creates a new version. Past results keep their original version, so trends stay comparable.</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead><tr className="border-b border-[var(--glass-border)] text-left text-xs text-muted-foreground"><th className="px-2 py-2 font-medium">Prompt</th><th className="px-2 py-2 font-medium">Set</th><th className="px-2 py-2 font-medium">Version</th><th className="px-2 py-2 font-medium">Value (est.)</th><th className="px-2 py-2 font-medium">Footer</th><th className="px-2 py-2 font-medium">Status</th></tr></thead>
          <tbody className="divide-y divide-[var(--glass-border)]">
            {shown.map((p) => (
              <tr key={p.id} className={p.isActive ? "" : "opacity-50"}>
                <td className="px-2 py-2">
                  {editing === p.id ? (
                    <div className="flex gap-1"><input className={input} value={editText} onChange={(e) => setEditText(e.target.value)} /><button className={btnPrimary} onClick={() => { patch(p.id, { query: editText }); setEditing(null); }}>Save</button></div>
                  ) : <button className="text-left hover:underline" onClick={() => { setEditing(p.id); setEditText(p.query); }}>{p.query}</button>}
                </td>
                <td className="px-2 py-2"><Badge>{p.promptSet?.name ?? "—"}</Badge></td>
                <td className="px-2 py-2 tabular-nums">v{p.currentVersion}</td>
                <td className="px-2 py-2 tabular-nums text-muted-foreground">{p.revenue?.estimatedRevenue ? Math.round(p.revenue.estimatedRevenue).toLocaleString() : "—"}</td>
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
