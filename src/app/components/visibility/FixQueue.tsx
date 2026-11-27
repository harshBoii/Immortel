"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Badge, btn, btnPrimary, input } from "./ui";
import { stripMarkdown } from "@/lib/markdown/mini";
import { LoadingRegion, Skeleton, SkeletonText } from "@/app/components/common/Skeleton";

type FixRow = { id: string; title: string; type: string; status: string; priority: number; impact: number; confidence: number; effort: string; publishTarget: string; createdAt: string; _count: { evidence: number } };
type FixDetail = FixRow & {
  why: string | null; expectedEffect: string | null; targetUrl: string | null;
  payload: { instructions?: string; jsonld?: unknown; draft?: { title: string; html: string; note: string } } & Record<string, unknown>;
  verification: { status: string; reason: string; computedAt: string } | null; approvedBy: string | null; approvedAt: string | null;
  evidence: Array<{ id: string; kind: string; refId: string; label: string | null; quote: string | null }>;
  events: Array<{ id: string; actor: string | null; fromStatus: string | null; toStatus: string; note: string | null; at: string }>;
};

const TYPE_LABEL: Record<string, string> = {
  CRAWLER_ACCESS: "Crawler", JS_CONTENT: "Crawler", STRUCTURED_DATA: "Schema", WRONG_FACT_OWN: "Wrong fact", WRONG_FACT_THIRD_PARTY: "Wrong fact",
  MISSING_CONTENT: "Content", EARNED_MEDIA: "Earned media", ENTITY: "Entity",
};
const STATUS_TONE: Record<string, "neutral" | "good" | "warn" | "bad" | "info"> = {
  DRAFT: "neutral", IN_REVIEW: "info", APPROVED: "good", PUBLISHED: "good", MEASURING: "info", VERIFIED: "good", INCONCLUSIVE: "warn", NOT_VERIFIED: "bad", DISMISSED: "neutral",
};
const dots = (v: number) => "●".repeat(Math.max(1, Math.round(v * 5))).padEnd(5, "○");

function EvidenceLink({ e }: { e: FixDetail["evidence"][number] }) {
  if (e.kind === "SOURCE" && /^https?:/.test(e.refId)) return <a className="underline-offset-2 hover:underline" href={e.refId} target="_blank" rel="noreferrer">{e.label ?? e.refId}</a>;
  if (e.kind === "CHAT_MESSAGE") return <Link className="hover:underline" href={`/ask-ai/conversations/${e.refId}`}>{e.label ?? "Chat"}</Link>;
  if (e.kind === "ANSWER") return <Link className="hover:underline" href={`/visibility/answers`}>{e.label ?? "Answer"}</Link>;
  return <span>{e.label ?? e.refId}</span>;
}

export function FixQueue({ initialId }: { initialId?: string }) {
  const [rows, setRows] = useState<FixRow[] | null>(null); // null = first load
  const [listLoading, setListLoading] = useState(true);
  const [opening, setOpening] = useState<string | null>(null);
  const [filter, setFilter] = useState({ status: "open", type: "" });
  const [sel, setSel] = useState<FixDetail | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [jsonld, setJsonld] = useState("");

  const load = useCallback(async () => {
    const q = new URLSearchParams({ ...(filter.status ? { status: filter.status } : {}), ...(filter.type ? { type: filter.type } : {}) });
    setListLoading(true);
    try {
      const d = await fetch(`/api/visibility/fixes?${q}`).then((r) => r.json());
      setRows(d.fixes ?? []);
    } finally {
      setListLoading(false);
    }
  }, [filter]);
  const open = useCallback(async (id: string) => {
    setOpening(id);
    try {
      const d = await fetch(`/api/visibility/fixes/${id}`).then((r) => r.json());
      setSel(d.fix);
      setJsonld(d.fix?.payload?.jsonld ? JSON.stringify(d.fix.payload.jsonld, null, 2) : "");
      setMsg(null);
    } finally {
      setOpening(null);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (initialId) open(initialId); }, [initialId, open]);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    if (!sel) return;
    setBusy(action);
    setMsg(null);
    const res = await fetch(`/api/visibility/fixes/${sel.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
    const d = await res.json();
    setBusy(null);
    if (!res.ok) return setMsg(d.error ?? "Failed");
    if (d.note) setMsg(d.note);
    await Promise.all([open(sel.id), load()]);
  }

  async function regenerate() {
    setBusy("generate");
    const d = await fetch("/api/visibility/fixes/generate", { method: "POST" }).then((r) => r.json());
    setBusy(null);
    setMsg(`Checked evidence: ${d.generated} fix candidates.`);
    load();
  }

  const s = sel?.status;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="lg:col-span-3">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {[["open", "Open"], ["PUBLISHED", "Published"], ["MEASURING", "Measuring"], ["DISMISSED", "Dismissed"], ["", "All"]].map(([v, l]) => (
            <button key={v} onClick={() => setFilter((f) => ({ ...f, status: v }))} className={`rounded-full border px-2.5 py-0.5 text-xs ${filter.status === v ? "border-primary bg-primary/10" : "border-[var(--glass-border)] text-muted-foreground"}`}>{l}</button>
          ))}
          <select className={`${input} ml-auto w-auto py-1 text-xs`} value={filter.type} onChange={(e) => setFilter((f) => ({ ...f, type: e.target.value }))} aria-label="Fix type">
            <option value="">All types</option>
            {Object.keys(TYPE_LABEL).map((t) => <option key={t} value={t}>{t.replace(/_/g, " ").toLowerCase()}</option>)}
          </select>
          <button className={btn} onClick={regenerate} disabled={busy === "generate"}>{busy === "generate" ? "Checking…" : "Re-check evidence"}</button>
        </div>
        {rows === null || (listLoading && !rows.length) ? (
          <LoadingRegion label="Loading fixes" className="space-y-2">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-3">
                <Skeleton className="h-4 w-3/4" />
                <div className="mt-2 flex gap-1.5"><Skeleton className="h-4 w-16 rounded-full" /><Skeleton className="h-4 w-14 rounded-full" /><Skeleton className="h-3 w-28" /></div>
              </div>
            ))}
          </LoadingRegion>
        ) : !rows.length ? (
          <p className="rounded-xl border border-dashed border-[var(--glass-border)] p-6 text-center text-sm text-muted-foreground">No fixes here. Fixes are generated from runs, the crawler check, wrong facts and visitor chats.</p>
        ) : (
          <ol className={`space-y-2 transition-opacity ${listLoading ? "opacity-60" : ""}`} aria-busy={listLoading || undefined}>
            {rows.map((r, i) => (
              <li key={r.id}>
                <button onClick={() => open(r.id)} className={`w-full rounded-xl border p-3 text-left transition ${sel?.id === r.id ? "border-primary bg-primary/5" : "border-[var(--glass-border)] bg-[var(--glass)] hover:bg-[var(--glass-hover)]"}`} data-testid="fix-row">
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 w-5 text-xs text-muted-foreground">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{r.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <Badge>{TYPE_LABEL[r.type] ?? r.type}</Badge>
                        <Badge tone={STATUS_TONE[r.status]}>{r.status.replace("_", " ").toLowerCase()}</Badge>
                        <span title="impact">impact {dots(r.impact)}</span>
                        <span>effort {r.effort}</span>
                        <span>· {r._count.evidence} evidence</span>
                        <span className="ml-auto tabular-nums">priority {r.priority}</span>
                      </div>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="lg:col-span-2">
        {opening && opening !== sel?.id ? (
          <LoadingRegion label="Loading fix" className="sticky top-4 space-y-4 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4">
            <div className="flex gap-1.5"><Skeleton className="h-4 w-16 rounded-full" /><Skeleton className="h-4 w-14 rounded-full" /></div>
            <Skeleton className="h-5 w-4/5" />
            <SkeletonText lines={3} />
            <SkeletonText lines={4} />
          </LoadingRegion>
        ) : !sel ? <p className="rounded-xl border border-dashed border-[var(--glass-border)] p-6 text-center text-sm text-muted-foreground">Select a fix to see why, the evidence behind it, and what to do.</p> : (
          <div className="sticky top-4 space-y-3 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4" data-testid="fix-detail">
            <div>
              <div className="flex flex-wrap gap-1.5"><Badge>{TYPE_LABEL[sel.type]}</Badge><Badge tone={STATUS_TONE[sel.status]}>{sel.status.replace("_", " ").toLowerCase()}</Badge></div>
              <h3 className="mt-2 text-base font-semibold text-foreground">{sel.title}</h3>
            </div>
            <div className="text-sm"><p className="text-xs font-medium text-muted-foreground">Why</p><p>{sel.why}</p></div>
            {sel.expectedEffect ? <div className="text-sm"><p className="text-xs font-medium text-muted-foreground">Expected effect (estimate)</p><p>{sel.expectedEffect}</p></div> : null}
            <p className="text-[11px] text-muted-foreground">Priority {sel.priority} = impact {sel.impact.toFixed(2)} × confidence {sel.confidence.toFixed(2)} ÷ effort {sel.effort}</p>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Evidence</p>
              <ul className="mt-1 space-y-1.5 text-xs">
                {sel.evidence.map((e) => (
                  <li key={e.id} className="rounded-lg bg-background/50 p-2">
                    <span className="mr-1 text-muted-foreground">{e.kind.replace("_", " ").toLowerCase()}:</span><EvidenceLink e={e} />
                    {e.quote ? <p className="mt-1 italic text-foreground/70">“{stripMarkdown(e.quote)}”</p> : null}
                  </li>
                ))}
              </ul>
            </div>
            {sel.payload?.instructions ? <div className="rounded-lg bg-background/50 p-2 text-xs"><b>What to do:</b> {sel.payload.instructions}</div> : null}
            {sel.type === "MISSING_CONTENT" ? (
              <div className="space-y-2">
                <button className={btn} onClick={() => act("draft")} disabled={!!busy || !["DRAFT", "IN_REVIEW"].includes(s!)}>{busy === "draft" ? "Drafting…" : sel.payload?.draft ? "Re-draft from brand facts" : "Draft answer from brand facts"}</button>
                {sel.payload?.draft ? (
                  <div className="rounded-lg border border-[var(--glass-border)] bg-background/60 p-2 text-xs">
                    <p className="font-medium">{sel.payload.draft.title}</p>
                    <div className="prose-sm mt-1" dangerouslySetInnerHTML={{ __html: sel.payload.draft.html || "<i>No grounded answer.</i>" }} />
                    <p className="mt-1 text-muted-foreground">{sel.payload.draft.note}</p>
                  </div>
                ) : null}
              </div>
            ) : null}
            {sel.type === "STRUCTURED_DATA" && ["DRAFT", "IN_REVIEW"].includes(s!) ? (
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">JSON-LD to add (validated before saving)</p>
                <textarea className={`${input} h-28 font-mono text-[11px]`} value={jsonld} onChange={(e) => setJsonld(e.target.value)} placeholder='{"@context":"https://schema.org","@type":"Organization",...}' />
                <button className={btn} onClick={() => { try { const v = JSON.parse(jsonld); if (!v["@type"]) throw new Error(); act("edit", { payload: { jsonld: v } }); } catch { setMsg("That isn't valid JSON-LD (needs @type)."); } }}>Save JSON-LD</button>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2 border-t border-[var(--glass-border)] pt-3">
              {s === "DRAFT" ? <button className={btn} onClick={() => act("submit")} disabled={!!busy}>Send for review</button> : null}
              {s === "DRAFT" || s === "IN_REVIEW" ? <button className={btnPrimary} onClick={() => act("approve")} disabled={!!busy} data-testid="approve">Approve</button> : null}
              {s === "APPROVED" ? <button className={btnPrimary} onClick={() => act("publish")} disabled={!!busy} data-testid="publish">{busy === "publish" ? "Publishing…" : sel.publishTarget === "WORDPRESS" ? "Publish to WordPress" : "Mark as done"}</button> : null}
              {["PUBLISHED", "MEASURING", "VERIFIED", "INCONCLUSIVE", "NOT_VERIFIED"].includes(s!) ? <button className={btn} onClick={() => act("rollback")} disabled={!!busy}>Roll back</button> : null}
              {["DRAFT", "IN_REVIEW", "APPROVED"].includes(s!) ? <button className={btn} onClick={() => act("dismiss")} disabled={!!busy}>Dismiss</button> : null}
              {s === "DISMISSED" ? <button className={btn} onClick={() => act("reopen")} disabled={!!busy}>Reopen</button> : null}
            </div>
            {sel.verification ? <div className="rounded-lg bg-background/50 p-2 text-xs" data-testid="verification"><b>Verification:</b> {sel.verification.status.replace("_", " ").toLowerCase()} — {sel.verification.reason} <span className="text-muted-foreground">({new Date(sel.verification.computedAt).toLocaleDateString("en-IN")})</span></div> : null}
            {sel.approvedBy ? <p className="text-[11px] text-muted-foreground">Approved by {sel.approvedBy} · {sel.approvedAt ? new Date(sel.approvedAt).toLocaleString("en-IN") : ""}</p> : <p className="text-[11px] text-muted-foreground">Nothing is published without an approval.</p>}
            {msg ? <p className="text-xs text-foreground/80" role="status">{msg}</p> : null}
            <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">History ({sel.events.length})</summary>
              <ul className="mt-1 space-y-0.5">{sel.events.map((e) => <li key={e.id}>{new Date(e.at).toLocaleString("en-IN")} · {e.actor}: {e.fromStatus ? `${e.fromStatus} → ` : ""}{e.toStatus}{e.note ? ` — ${e.note}` : ""}</li>)}</ul>
            </details>
          </div>
        )}
      </div>
    </div>
  );
}
