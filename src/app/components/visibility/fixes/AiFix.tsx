"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Database, Loader2, RefreshCw } from "lucide-react";
import { btn, btnPrimary } from "@/app/components/visibility/ui";
import { ArticlePreview, BackToQueue, PublishBar, QuestionCard, useFix, type Article } from "./ArticleTools";

/** "Let Floatic write it": a full article from Data Mine, then publish or download it. */
export function AiFix({ id }: { id: string }) {
  const { fix, publishTo, error, reload } = useFix(id);
  const [article, setArticle] = useState<Article | null>(null);
  const [writing, setWriting] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (!fix || loaded.current) return;
    loaded.current = true;
    if (fix.payload.article?.mode === "ai") setArticle(fix.payload.article);
  }, [fix]);

  async function write() {
    setWriting(true);
    setWriteError(null);
    try {
      const res = await fetch(`/api/visibility/fixes/${id}/content`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "ai" }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? "Couldn't write the article");
      setArticle(d.article);
      await reload();
    } catch (e) {
      setWriteError((e as Error).message);
    } finally {
      setWriting(false);
    }
  }

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!fix) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>;
  const question = String(fix.payload.query ?? "");
  const live = ["PUBLISHED", "MEASURING", "VERIFIED", "INCONCLUSIVE", "NOT_VERIFIED"].includes(fix.status);

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div>
        <BackToQueue id={id} />
        <QuestionCard question={question}>
          <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
            <Database className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              Floatic writes a full article that answers this, using only what&apos;s in your{" "}
              <Link href="/geo/data-mine" className="text-primary hover:underline">Data Mine</Link>: your profile, products, sources and confirmed facts. Nothing is made up; if something isn&apos;t there, it won&apos;t be in the article.
            </span>
          </p>
        </QuestionCard>
      </div>

      {!article ? (
        <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass)] p-6 text-center">
          {writing ? (
            <>
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" aria-hidden />
              <p className="mt-3 text-sm font-medium text-foreground">Writing your article…</p>
              <p className="mt-1 text-xs text-muted-foreground">This usually takes one to two minutes. You can stay on this page.</p>
            </>
          ) : (
            <>
              <p className="text-sm text-foreground">Ready when you are.</p>
              <button type="button" className={`${btnPrimary} mt-3`} onClick={() => void write()}>Write my article</button>
            </>
          )}
          {writeError ? <p className="mt-3 text-sm text-destructive">{writeError}</p> : null}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Read it through. If it&apos;s right, approve it below.</p>
            {!live ? (
              <button type="button" className={btn} onClick={() => void write()} disabled={writing}>
                {writing ? <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="mr-1.5 inline h-4 w-4" aria-hidden />}
                {writing ? "Writing…" : "Write it again"}
              </button>
            ) : null}
          </div>
          {writeError ? <p className="text-sm text-destructive">{writeError}</p> : null}
          <ArticlePreview article={article} />
          <PublishBar fix={fix} article={article} publishTo={publishTo} onPublished={() => void reload()} />
        </>
      )}
    </div>
  );
}
