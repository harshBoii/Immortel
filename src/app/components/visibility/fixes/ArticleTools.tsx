"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Download, FileText, Loader2 } from "lucide-react";
import { Markdown } from "@/app/components/visibility/Markdown";
import { btn, btnPrimary } from "@/app/components/visibility/ui";
import { downloadHtml, downloadPdf } from "./export";

export type ArticleIssue = { code: string; severity: "high" | "medium"; message: string; fix: string };
export type Article = {
  mode: "ai" | "manual";
  question: string;
  title: string;
  slug: string;
  seoDescription: string;
  markdown: string;
  html: string;
  headings: string[];
  faq: Array<{ q: string; a: string }>;
  faqJsonLd: Record<string, unknown> | null;
  issues: ArticleIssue[];
  basis: string;
  createdAt: string;
};
export type ContentFix = {
  id: string;
  type: string;
  status: string;
  title: string;
  why: string | null;
  payload: { query?: string; article?: Article } & Record<string, unknown>;
};

/** Load one fix and where publishing will go. */
export function useFix(id: string) {
  const [fix, setFix] = useState<ContentFix | null>(null);
  const [publishTo, setPublishTo] = useState<string>("MANUAL");
  const [error, setError] = useState<string | null>(null);
  const fetchFix = useCallback(
    () =>
      fetch(`/api/visibility/fixes/${id}`, { cache: "no-store" }).then(async (res) => {
        const d = await res.json().catch(() => ({}));
        return res.ok ? { fix: d.fix as ContentFix, publishTo: (d.publishTo as string) ?? "MANUAL" } : { error: (d.error as string) ?? "Couldn't load this fix" };
      }),
    [id]
  );
  const apply = useCallback((r: { fix?: ContentFix; publishTo?: string; error?: string }) => {
    if (r.error) return setError(r.error);
    setFix(r.fix ?? null);
    setPublishTo(r.publishTo ?? "MANUAL");
  }, []);
  const reload = useCallback(async () => apply(await fetchFix()), [apply, fetchFix]);
  useEffect(() => {
    let alive = true;
    fetchFix().then((r) => {
      if (alive) apply(r);
    });
    return () => {
      alive = false;
    };
  }, [fetchFix, apply]);
  return { fix, publishTo, error, reload };
}

export function BackToQueue({ id }: { id: string }) {
  return (
    <Link href={`/visibility/fixes?id=${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Back to fix queue
    </Link>
  );
}

export function QuestionCard({ question, children }: { question: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass)] p-5">
      <p className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">The question people ask AI</p>
      <p className="mt-1.5 text-lg font-semibold text-foreground">“{question}”</p>
      {children}
    </div>
  );
}

/** How the article will look, plus the bits we add (title, description, headings, FAQ). */
export function ArticlePreview({ article }: { article: Article }) {
  return (
    <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass)] p-5">
      <div className="mb-4 grid gap-3 rounded-xl border border-[var(--glass-border)] bg-background/40 p-4 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">Page title</p>
          <p className="font-medium text-foreground">{article.title}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Search description</p>
          <p className="text-foreground/85">{article.seoDescription || <span className="text-muted-foreground">Not set</span>}</p>
        </div>
        {article.headings.length ? (
          <div className="sm:col-span-2">
            <p className="text-xs text-muted-foreground">Sections</p>
            <p className="text-foreground/85">{article.headings.join(" · ")}</p>
          </div>
        ) : null}
      </div>
      <article className="max-w-none text-sm leading-relaxed">
        <Markdown text={article.markdown} />
      </article>
      {article.faq.length ? (
        <div className="mt-5 border-t border-[var(--glass-border)] pt-4">
          <p className="mb-2 text-sm font-semibold text-foreground">FAQ (added as search markup)</p>
          <dl className="grid gap-2 text-sm">
            {article.faq.map((f) => (
              <div key={f.q}>
                <dt className="font-medium text-foreground">{f.q}</dt>
                <dd className="text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      <p className="mt-4 text-xs text-muted-foreground">{article.basis}</p>
    </div>
  );
}

const TARGET_NAME: Record<string, string> = { WORDPRESS: "WordPress", WEBFLOW: "Webflow" };

/** Approve + publish (or approve and add it yourself), and download as HTML or PDF. */
export function PublishBar({ fix, article, publishTo, onPublished }: { fix: ContentFix; article: Article; publishTo: string; onPublished: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const live = ["PUBLISHED", "MEASURING", "VERIFIED", "INCONCLUSIVE", "NOT_VERIFIED"].includes(fix.status);
  const target = TARGET_NAME[publishTo];

  async function post(action: string) {
    const res = await fetch(`/api/visibility/fixes/${fix.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error ?? "Something went wrong");
    return d as { note?: string };
  }

  async function approveAndPublish() {
    setBusy("publish");
    setError(null);
    try {
      if (fix.status !== "APPROVED") await post("approve");
      const r = await post("publish");
      setDone(target ? `Published to ${target}. We'll measure whether AI apps start using it on the next runs.` : r.note ?? "Marked as done. Add it to your site, then we'll measure the effect on the next runs.");
      onPublished();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function download(kind: "html" | "pdf") {
    setBusy(kind);
    try {
      if (kind === "html") downloadHtml(article);
      else await downloadPdf(article);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-2xl border border-primary/30 bg-primary/[0.06] p-5">
      {done || live ? (
        <p className="flex items-start gap-2 text-sm text-emerald-700 dark:text-emerald-300">
          <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {done ?? "This answer is live. We're measuring whether AI apps start using it."}
        </p>
      ) : (
        <>
          <p className="text-sm font-semibold text-foreground">Happy with it?</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {target
              ? `Approve it and we'll publish it to your ${target} site.`
              : "No website is connected, so download it and add it to your site yourself. Then mark it as done so we can measure the effect."}
          </p>
        </>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!done && !live ? (
          <button type="button" className={btnPrimary} onClick={() => void approveAndPublish()} disabled={!!busy} data-testid="approve-publish">
            {busy === "publish" ? <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" aria-hidden /> : null}
            {target ? `Approve & publish to ${target}` : "Approve & mark as added"}
          </button>
        ) : null}
        <button type="button" className={btn} onClick={() => void download("html")} disabled={!!busy}>
          <FileText className="mr-1.5 inline h-4 w-4" aria-hidden /> Download HTML
        </button>
        <button type="button" className={btn} onClick={() => void download("pdf")} disabled={!!busy}>
          {busy === "pdf" ? <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" aria-hidden /> : <Download className="mr-1.5 inline h-4 w-4" aria-hidden />} Download PDF
        </button>
      </div>
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
