"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, btn, btnPrimary, input } from "./ui";

type Fact = { id: string; key: string; label: string; value: string; unit: string | null; validFrom: string; validTo: string | null; origin: string; confirmed: boolean; severity: string };

export function FactsClient() {
  const [facts, setFacts] = useState<Fact[]>([]);
  const [form, setForm] = useState({ key: "", label: "", value: "", unit: "", severity: "NORMAL" });
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => setFacts((await fetch("/api/visibility/facts").then((r) => r.json())).facts ?? []), []);
  useEffect(() => { let live = true; fetch("/api/visibility/facts").then((r) => r.json()).then((d) => { if (live) setFacts(d.facts ?? []); }); return () => { live = false; }; }, []);
  const current = facts.filter((f) => !f.validTo);
  const past = (key: string) => facts.filter((f) => f.key === key && f.validTo);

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
  async function seed() {
    const d = await fetch("/api/visibility/facts/seed", { method: "POST" }).then((r) => r.json());
    setMsg(`Added ${d.created} suggested facts from your brand profile and shop. Confirm the ones that are right.`);
    load();
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-3 sm:grid-cols-6">
        <input className={input} placeholder="key (e.g. starting_price)" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} aria-label="Key" />
        <input className={`${input} sm:col-span-2`} placeholder="Label (e.g. Starting price)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} aria-label="Label" />
        <input className={input} placeholder="Value (e.g. ₹1,299/mo)" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} aria-label="Value" />
        <select className={input} value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} aria-label="Severity"><option value="URGENT">Urgent if wrong</option><option value="HIGH">High</option><option value="NORMAL">Normal</option></select>
        <button className={btnPrimary} onClick={save} disabled={!form.key || !form.value}>Save fact</button>
      </div>
      <div className="flex gap-2"><button className={btn} onClick={seed}>Suggest facts from my profile</button></div>
      {msg ? <p className="text-xs text-foreground/80" role="status">{msg}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead><tr className="border-b border-[var(--glass-border)] text-left text-xs text-muted-foreground"><th className="px-2 py-2 font-medium">Fact</th><th className="px-2 py-2 font-medium">True value</th><th className="px-2 py-2 font-medium">Old values</th><th className="px-2 py-2 font-medium">If wrong</th><th className="px-2 py-2 font-medium">Status</th></tr></thead>
          <tbody className="divide-y divide-[var(--glass-border)]">
            {current.map((f) => (
              <tr key={f.id}>
                <td className="px-2 py-2"><span className="font-medium">{f.label}</span><span className="ml-1 font-mono text-[11px] text-muted-foreground">{f.key}</span></td>
                <td className="px-2 py-2">{f.value}{f.unit ? ` ${f.unit}` : ""}<div className="text-[11px] text-muted-foreground">since {new Date(f.validFrom).toLocaleDateString("en-IN")}</div></td>
                <td className="px-2 py-2 text-xs text-muted-foreground">{past(f.key).map((p) => p.value).join(", ") || "—"}</td>
                <td className="px-2 py-2"><select className={`${input} w-auto py-1 text-xs`} value={f.severity} onChange={(e) => patch(f.id, { severity: e.target.value })} aria-label="Severity"><option value="URGENT">Urgent</option><option value="HIGH">High</option><option value="NORMAL">Normal</option></select></td>
                <td className="px-2 py-2">{f.confirmed ? <Badge tone="good">Confirmed</Badge> : <button className={btn} onClick={() => patch(f.id, { confirmed: true })}>Confirm</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">Only confirmed facts are used to flag wrong answers and to correct engines in the Ask AI widget.</p>
    </div>
  );
}
