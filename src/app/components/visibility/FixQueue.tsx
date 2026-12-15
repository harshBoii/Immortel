"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bot, ChevronDown, ExternalLink, PenLine } from "lucide-react";
import { Badge, btn, btnPrimary, input } from "./ui";
import { stripMarkdown } from "@/lib/markdown/mini";
import { LoadingRegion, Skeleton, SkeletonText } from "@/app/components/common/Skeleton";
import { STATUS_LABEL, STATUS_TONE, TYPE_LABEL, displayTitle, evidenceLabel, impactLabel, whatsWrong } from "./fixes/fix-copy";

type FixRow = { id: string; title: string; type: string; status: string; priority: number; impact: number; confidence: number; effort: string; publishTarget: string; createdAt: string; why: string | null; payload?: { query?: string }; _count: { evidence: number } };
type FixDetail = FixRow & {
  why: string | null; expectedEffect: string | null; targetUrl: string | null;
  payload: { query?: string; instructions?: string; jsonld?: unknown; article?: { mode: "ai" | "manual" } } & Record<string, unknown>;
  verification: { status: string; reason: string; computedAt: string } | null; approvedBy: string | null; approvedAt: string | null;
  evidence: Array<{ id: string; kind: string; refId: string; label: string | null; quote: string | null }>;
  events: Array<{ id: string; actor: string | null; fromStatus: string | null; toStatus: string; note: string | null; at: string }>;
};

const OPEN = ["DRAFT", "IN_REVIEW", "APPROVED"];
const LIVE = ["PUBLISHED", "MEASURING", "VERIFIED", "INCONCLUSIVE", "NOT_VERIFIED"];
const TARGET_NAME: Record<string, string> = { WORDPRESS: "WordPress", WEBFLOW: "Webflow" };

function EvidenceItem({ e }: { e: FixDetail["evidence"][number] }) {
  const { heading, detail } = evidenceLabel(e.kind, e.label);
  const link =
    e.kind === "SOURCE" && /^https?:/.test(e.refId) ? { href: e.refId, ext: true } :
    e.kind === "CHAT_MESSAGE" ? { href: `/ask-ai/conversations/${e.refId}`, ext: false } :
    e.kind === "ANSWER" ? { href: "/visibility/answers", ext: false } : null;
  const body = e.kind === "PROMPT" ? `“${e.label ?? e.refId}”` : e.kind === "ANSWER" ? null : e.label ?? e.refId;
  return (
    <li className="rounded-xl border border-[var(--glass-border)] bg-background/40 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">{heading}</p>
        <span className="flex items-baseline gap-2 text-[11px] text-muted-foreground">
          {detail}
          {link ? (
            link.ext ? <a className="inline-flex items-center gap-0.5 text-primary hover:underline" href={link.href} target="_blank" rel="noreferrer">Open <ExternalLink className="h-3 w-3" /></a>
              : <Link className="text-primary hover:underline" href={link.href}>Open</Link>
          ) : null}
        </span>
      </div>
      {body ? <p className="mt-1 text-sm text-foreground/85">{body}</p> : null}
      {e.quote ? <p className="mt-1.5 border-l-2 border-[var(--glass-border)] pl-2.5 text-sm text-muted-foreground">{stripMarkdown(e.quote)}</p> : null}
    </li>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">{title}</p>
      {children}
    </div>
  );
}

export function FixQueue({ initialId }: { initialId?: string }) {
  const [rows, setRows] = useState<FixRow[] | null>(null); // null = first load
  const [listLoading, setListLoading] = useState(true);
  const [opening, setOpening] = useState<string | null>(null);
  const [filter, setFilter] = useState({ status: "open", type: "" });
  const [sel, setSel] = useState<FixDetail | null>(null);
  const [publishTo, setPublishTo] = useState("MANUAL");
  const [showEvidence, setShowEvidence] = useState(false);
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
  const open = useCallback(async (id: string, keepEvidence = false) => {
    setOpening(id);
    try {
      const d = await fetch(`/api/visibility/fixes/${id}`).then((r) => r.json());
      setSel(d.fix);
      setPublishTo(d.publishTo ?? "MANUAL");
      setJsonld(d.fix?.payload?.jsonld ? JSON.stringify(d.fix.payload.jsonld, null, 2) : "");
      if (!keepEvidence) setShowEvidence(false);
      setMsg(null);
    } finally {
      setOpening(null);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (initialId) open(initialId); }, [initialId, open]);

  async function post(action: string, extra: Record<string, unknown> = {}) {
    const res = await fetch(`/api/visibility/fixes/${sel!.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error ?? "Something went wrong");
    return d as { note?: string };
  }

  async function act(action: string, extra: Record<string, unknown> = {}) {
    if (!sel) return;
    setBusy(action);
    setMsg(null);
    try {
      const d = await post(action, extra);
      if (d.note) setMsg(d.note);
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(null);
    await Promise.all([open(sel.id, true), load()]);
  }

  /** Non-content fixes: one step to record (and, where connected, apply) the fix. */
  async function markFixed() {
    if (!sel) return;
    setBusy("fixed");
    setMsg(null);
    try {
      if (sel.status !== "APPROVED") await post("approve");
      const d = await post("publish");
      setMsg(d.note ?? "Done. We'll measure the effect on the next runs.");
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(null);
    await Promise.all([open(sel.id, true), load()]);
  }

  async function regenerate() {
    setBusy("generate");
    const d = await fetch("/api/visibility/fixes/generate", { method: "POST" }).then((r) => r.json());
    setBusy(null);
    setMsg(`Checked your latest data: ${d.generated} things to fix.`);
    load();
  }

  const s = sel?.status ?? "";
  const target = TARGET_NAME[publishTo];
  const canWordpress = target && ["WRONG_FACT_OWN", "STRUCTURED_DATA", "ENTITY"].includes(sel?.type ?? "");

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="lg:col-span-3">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {[["open", "To do"], ["PUBLISHED", "Live"], ["MEASURING", "Measuring"], ["DISMISSED", "Dismissed"], ["", "All"]].map(([v, l]) => (
            <button key={v} onClick={() => setFilter((f) => ({ ...f, status: v }))} className={`rounded-full border px-3 py-1 text-xs ${filter.status === v ? "border-primary bg-primary/10 text-foreground" : "border-[var(--glass-border)] text-muted-foreground"}`}>{l}</button>
          ))}
          <select className={`${input} ml-auto w-auto py-1 text-xs`} value={filter.type} onChange={(e) => setFilter((f) => ({ ...f, type: e.target.value }))} aria-label="Kind of fix">
            <option value="">All kinds</option>
            {Object.entries(TYPE_LABEL).map(([t, l]) => <option key={t} value={t}>{l}</option>)}
          </select>
          <button className={btn} onClick={regenerate} disabled={busy === "generate"}>{busy === "generate" ? "Checking…" : "Look for new fixes"}</button>
        </div>
        {rows === null || (listLoading && !rows.length) ? (
          <LoadingRegion label="Loading fixes" className="space-y-2">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-3">
                <Skeleton className="h-4 w-3/4" />
                <div className="mt-2 flex gap-1.5"><Skeleton className="h-4 w-20 rounded-full" /><Skeleton className="h-3 w-24" /></div>
              </div>
            ))}
          </LoadingRegion>
        ) : !rows.length ? (
          <p className="rounded-xl border border-dashed border-[var(--glass-border)] p-6 text-center text-sm text-muted-foreground">Nothing to fix here. New fixes appear after measurements, the crawler check, fact reviews and visitor chats.</p>
        ) : (
          <ol className={`space-y-2 transition-opacity ${listLoading ? "opacity-60" : ""}`} aria-busy={listLoading || undefined}>
            {rows.map((r, i) => (
              <li key={r.id}>
                <button onClick={() => open(r.id)} className={`w-full rounded-xl border p-3.5 text-left transition ${sel?.id === r.id ? "border-primary bg-primary/5" : "border-[var(--glass-border)] bg-[var(--glass)] hover:bg-[var(--glass-hover)]"}`} data-testid="fix-row">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 w-5 text-xs text-muted-foreground">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{displayTitle(r)}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <Badge>{TYPE_LABEL[r.type] ?? r.type}</Badge>
                        {r.status !== "DRAFT" ? <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status] ?? r.status}</Badge> : null}
                        <span>{impactLabel(r.impact)}</span>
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
            <div className="flex gap-1.5"><Skeleton className="h-4 w-20 rounded-full" /><Skeleton className="h-4 w-14 rounded-full" /></div>
            <Skeleton className="h-5 w-4/5" />
            <SkeletonText lines={3} />
            <SkeletonText lines={4} />
          </LoadingRegion>
        ) : !sel ? (
          <p className="rounded-xl border border-dashed border-[var(--glass-border)] p-6 text-center text-sm text-muted-foreground">Pick a fix to see what&apos;s wrong and how to fix it.</p>
        ) : (
          <div className="sticky top-4 space-y-5 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-5" data-testid="fix-detail">
            <div>
              <div className="flex flex-wrap gap-1.5">
                <Badge>{TYPE_LABEL[sel.type] ?? sel.type}</Badge>
                <Badge tone={STATUS_TONE[s]}>{STATUS_LABEL[s] ?? s}</Badge>
              </div>
              <h3 className="mt-2 text-base font-semibold text-foreground">{displayTitle(sel)}</h3>
            </div>

            <Section title="What's wrong">
              <p className="text-sm text-foreground">{whatsWrong(sel)}</p>
              {sel.why ? <p className="mt-1.5 text-sm text-muted-foreground">{sel.why}</p> : null}
            </Section>

            {sel.evidence.length ? (
              <div>
                <button type="button" onClick={() => setShowEvidence((v) => !v)} aria-expanded={showEvidence} className="flex w-full items-center justify-between rounded-lg border border-[var(--glass-border)] px-3 py-2 text-sm font-medium text-foreground hover:bg-[var(--glass-hover)]">
                  <span>{showEvidence ? "Hide evidence" : "Show evidence"} <span className="font-normal text-muted-foreground">({sel.evidence.length})</span></span>
                  <ChevronDown className={`h-4 w-4 transition-transform ${showEvidence ? "rotate-180" : ""}`} aria-hidden />
                </button>
                {showEvidence ? <ul className="mt-2 max-h-[45vh] space-y-2 overflow-y-auto pr-1">{sel.evidence.map((e) => <EvidenceItem key={e.id} e={e} />)}</ul> : null}
              </div>
            ) : null}

            {OPEN.includes(s) && sel.type === "MISSING_CONTENT" ? (
              <Section title="Fix it">
                {sel.payload.article ? (
                  <Link href={`/visibility/fixes/${sel.id}/${sel.payload.article.mode}`} className="mb-2 flex items-center justify-between rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-2.5 text-sm">
                    <span className="text-foreground">You have a draft {sel.payload.article.mode === "ai" ? "written by Floatic" : "you wrote"}</span>
                    <span className="font-semibold text-primary">Open draft →</span>
                  </Link>
                ) : null}
                <div className="grid gap-2">
                  <Link href={`/visibility/fixes/${sel.id}/manual`} className="group flex items-start gap-3 rounded-xl border border-[var(--glass-border)] bg-background/40 p-3.5 hover:border-primary/50">
                    <PenLine className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                    <span>
                      <span className="block text-sm font-semibold text-foreground">Write it yourself</span>
                      <span className="block text-xs text-muted-foreground">Paste your own answer. We check it and add the page title, description and FAQ markup from your words.</span>
                    </span>
                  </Link>
                  <Link href={`/visibility/fixes/${sel.id}/ai`} className="group flex items-start gap-3 rounded-xl border border-[var(--glass-border)] bg-background/40 p-3.5 hover:border-primary/50">
                    <Bot className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                    <span>
                      <span className="block text-sm font-semibold text-foreground">Let Floatic write it</span>
                      <span className="block text-xs text-muted-foreground">We write a full article from your Data Mine. You approve it, then publish or download it.</span>
                    </span>
                  </Link>
                </div>
              </Section>
            ) : null}

            {OPEN.includes(s) && sel.type !== "MISSING_CONTENT" ? (
              <Section title="How to fix it">
                {sel.payload.instructions ? <p className="text-sm text-foreground/85">{sel.payload.instructions}</p> : <p className="text-sm text-muted-foreground">Follow the evidence above, then mark it as fixed.</p>}
                {sel.type === "STRUCTURED_DATA" ? (
                  <div className="mt-3 space-y-1.5">
                    <p className="text-xs text-muted-foreground">Schema code to add to the page (JSON-LD). We check it before saving.</p>
                    <textarea className={`${input} h-28 font-mono text-[11px]`} value={jsonld} onChange={(e) => setJsonld(e.target.value)} placeholder='{"@context":"https://schema.org","@type":"Organization",...}' />
                    <button className={btn} onClick={() => { try { const v = JSON.parse(jsonld); if (!v["@type"]) throw new Error(); act("edit", { payload: { jsonld: v } }); } catch { setMsg("That isn't valid schema code (it needs an @type)."); } }}>Save schema</button>
                  </div>
                ) : null}
                <button className={`${btnPrimary} mt-3`} onClick={() => void markFixed()} disabled={!!busy} data-testid="publish">
                  {busy === "fixed" ? "Saving…" : canWordpress ? `Fix it on ${target}` : sel.type === "WRONG_FACT_THIRD_PARTY" || sel.type === "EARNED_MEDIA" ? "Add to my outreach list" : "I've fixed it"}
                </button>
              </Section>
            ) : null}

            {LIVE.includes(s) ? (
              <Section title="Status">
                <p className="text-sm text-foreground/85">
                  {s === "VERIFIED" ? "It worked: AI apps started mentioning you more after this went live." : s === "NOT_VERIFIED" ? "No change yet in how AI apps answer. Give it more time, or try a stronger answer." : s === "INCONCLUSIVE" ? "Too early to tell. We need a few more measurements." : "This is live. We're measuring whether AI apps change their answers over the next runs."}
                </p>
                {sel.verification ? <p className="mt-1 text-xs text-muted-foreground">{sel.verification.reason}</p> : null}
                <button className={`${btn} mt-3`} onClick={() => act("rollback")} disabled={!!busy}>Undo publishing</button>
              </Section>
            ) : null}

            {s === "DISMISSED" ? <button className={btn} onClick={() => act("reopen")} disabled={!!busy}>Reopen</button> : null}

            {msg ? <p className="text-sm text-foreground/80" role="status">{msg}</p> : null}

            <div className="flex items-center justify-between gap-3 border-t border-[var(--glass-border)] pt-3 text-xs text-muted-foreground">
              <details>
                <summary className="cursor-pointer">History ({sel.events.length})</summary>
                <ul className="mt-1 space-y-0.5">{sel.events.map((e) => <li key={e.id}>{new Date(e.at).toLocaleString()} · {e.note ?? `${STATUS_LABEL[e.fromStatus ?? ""] ?? "New"} → ${STATUS_LABEL[e.toStatus] ?? e.toStatus}`}</li>)}</ul>
              </details>
              {OPEN.includes(s) ? <button type="button" className="hover:text-foreground hover:underline" onClick={() => act("dismiss")} disabled={!!busy}>Not relevant, dismiss</button> : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
