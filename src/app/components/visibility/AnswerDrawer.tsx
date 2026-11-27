"use client";

import { useEffect, useState } from "react";
import { Markdown } from "./Markdown";
import { Badge } from "./ui";
import { LoadingRegion, Skeleton, SkeletonText } from "@/app/components/common/Skeleton";

type Sample = {
  id: string; engine: string; model: string; response: string; executedAt: string; sampleIndex: number | null; webSearch: boolean | null;
  status: string | null; brandMentioned: boolean | null; ownCited: boolean | null; costUsd: number | null;
  sources: Array<{ url: string; domain: string; title: string | null; isOwn: boolean; competitorName: string | null; position: number | null }>;
  citations: Array<{ mentionedName: string; rank: number | null; context: string | null }>;
  claims: Array<{ factKey: string | null; statedValue: string; quote: string; verdict: string; likelySourceUrl: string | null }>;
  prompt: { query: string };
};

const LABEL: Record<string, string> = { CHATGPT: "ChatGPT", PERPLEXITY: "Perplexity", GEMINI: "Gemini", CLAUDE: "Claude" };

/** Evidence drawer: every sample behind a prompt × engine cell, with sources and claims. */
export function AnswerDrawer({ promptId, engine, onClose }: { promptId: string; engine?: string; onClose: () => void }) {
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`/api/visibility/answers?promptId=${encodeURIComponent(promptId)}${engine ? `&engine=${engine}` : ""}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (live) { setSamples(d.samples ?? []); setFailed(false); } })
      .catch(() => { if (live) { setSamples([]); setFailed(true); } });
    return () => { live = false; };
  }, [promptId, engine]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]" onClick={onClose} role="dialog" aria-modal="true" aria-label="Answer evidence">
      <div className="h-full w-full max-w-2xl overflow-y-auto border-l border-[var(--glass-border)] bg-[var(--popover)] p-5 text-[var(--popover-foreground,inherit)] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">{engine ? LABEL[engine] : "All engines"} · scheduled answers via API</p>
            {samples === null ? <Skeleton className="mt-1.5 h-6 w-72 max-w-full" /> : <h3 className="text-lg font-semibold text-foreground">{samples[0]?.prompt.query ?? "Answers"}</h3>}
          </div>
          <button onClick={onClose} className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-foreground/5" aria-label="Close">✕</button>
        </div>
        {!samples ? (
          <LoadingRegion label="Loading answers" className="space-y-4">
            {[0, 1].map((i) => (
              <div key={i} className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4">
                <div className="mb-3 flex gap-2"><Skeleton className="h-5 w-24 rounded-full" /><Skeleton className="h-4 w-40" /><Skeleton className="h-5 w-24 rounded-full" /></div>
                <SkeletonText lines={6} />
                <div className="mt-4 space-y-1.5"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-3 w-1/2" /></div>
              </div>
            ))}
          </LoadingRegion>
        ) : failed ? <p className="text-sm text-red-600">Couldn&apos;t load answers. Close and try again.</p> : !samples.length ? <p className="text-sm text-muted-foreground">No answers yet for this prompt.</p> : (
          <div className="space-y-4">
            {samples.map((s) => {
              const names = s.citations.map((c) => ({ name: c.mentionedName, self: c.context === "self" }));
              return (
                <article key={s.id} className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge>{LABEL[s.engine] ?? s.engine} (API)</Badge>
                    <span>{s.model}{s.webSearch ? " · web search on" : ""}</span>
                    <span>· {new Date(s.executedAt).toLocaleString("en-IN")}</span>
                    {s.sampleIndex != null ? <span>· sample {s.sampleIndex + 1}</span> : null}
                    {s.brandMentioned ? <Badge tone="good">You&apos;re named</Badge> : <Badge tone="warn">You&apos;re not named</Badge>}
                    {s.ownCited ? <Badge tone="good">Your site cited</Badge> : null}
                  </div>
                  {s.status === "OK" ? <Markdown text={s.response} highlight={names} /> : <p className="text-sm text-red-600">This run failed.</p>}
                  {s.sources.length ? (
                    <ol className="mt-3 space-y-1 text-xs">
                      {s.sources.map((src, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="text-muted-foreground">[{src.position ?? i + 1}]</span>
                          <a href={src.url} target="_blank" rel="noreferrer" className="truncate text-sky-700 underline-offset-2 hover:underline dark:text-sky-300">{src.title || src.domain}</a>
                          <span className="shrink-0 text-muted-foreground">{src.domain}</span>
                          {src.isOwn ? <Badge tone="good">own</Badge> : src.competitorName ? <Badge tone="warn">{src.competitorName}</Badge> : null}
                        </li>
                      ))}
                    </ol>
                  ) : <p className="mt-3 text-xs text-muted-foreground">No sources cited.</p>}
                  {s.claims.length ? (
                    <div className="mt-3 space-y-1 border-t border-[var(--glass-border)] pt-2">
                      {s.claims.map((c, i) => (
                        <p key={i} className="text-xs">
                          <Badge tone={c.verdict === "MATCH" ? "good" : c.verdict === "UNVERIFIABLE" ? "neutral" : "bad"}>{c.verdict.toLowerCase()}</Badge>{" "}
                          <span className="text-foreground/80">{c.factKey ?? "claim"}: “{c.statedValue}”</span>
                          {c.likelySourceUrl ? <span className="text-muted-foreground"> · likely from {new URL(c.likelySourceUrl).hostname}</span> : null}
                        </p>
                      ))}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
