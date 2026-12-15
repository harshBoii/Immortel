"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Lightbulb, Loader2 } from "lucide-react";
import { btn, btnPrimary } from "@/app/components/visibility/ui";
import { ArticlePreview, BackToQueue, PublishBar, QuestionCard, useFix, type Article } from "./ArticleTools";

const TIPS = [
  "Start with a one- or two-sentence answer to the question. AI apps quote the first clear answer they find.",
  "Say your brand name, so the AI knows the answer is yours.",
  "Add real specifics: prices, sizes, places, steps. Vague answers don't get quoted.",
  "Only write what's true. You can use headings (## Like this) and bullet points (- like this).",
];

/** "Write it yourself": paste your answer, we check it, then publish or download it. */
export function ManualFix({ id }: { id: string }) {
  const { fix, publishTo, error, reload } = useFix(id);
  const [text, setText] = useState("");
  const [article, setArticle] = useState<Article | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [proceed, setProceed] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (!fix || loaded.current) return;
    loaded.current = true;
    const a = fix.payload.article;
    if (a?.mode === "manual") {
      setText(a.markdown);
      setArticle(a);
      setProceed(!a.issues.length);
    }
  }, [fix]);

  async function check() {
    setChecking(true);
    setCheckError(null);
    setProceed(false);
    try {
      const res = await fetch(`/api/visibility/fixes/${id}/content`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "manual", text }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? "Couldn't check your answer");
      setArticle(d.article);
      setProceed(!d.article.issues.length);
      await reload();
    } catch (e) {
      setCheckError((e as Error).message);
    } finally {
      setChecking(false);
    }
  }

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!fix) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>;
  const question = String(fix.payload.query ?? "");
  const high = article?.issues.filter((i) => i.severity === "high") ?? [];

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div>
        <BackToQueue id={id} />
        <QuestionCard question={question}>
          <p className="mt-2 text-sm text-muted-foreground">
            Write the answer you want AI apps to find on your site. We&apos;ll publish your words as they are, and only add a title, a search description and FAQ markup taken from your text.
          </p>
        </QuestionCard>
      </div>

      <div className="rounded-2xl border border-sky-500/25 bg-sky-500/[0.07] p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Lightbulb className="h-4 w-4 text-sky-500 dark:text-sky-400" aria-hidden /> What makes a good answer
        </p>
        <ul className="mt-2 grid gap-1 text-sm text-foreground/85">
          {TIPS.map((t) => (
            <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-500 dark:text-sky-400" aria-hidden />{t}</li>
          ))}
        </ul>
      </div>

      <div>
        <label htmlFor="manual-answer" className="mb-1.5 block text-sm font-medium text-foreground">Your answer</label>
        <textarea
          id="manual-answer"
          ref={editor}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProceed(false);
          }}
          rows={12}
          placeholder="Paste or write your answer here…"
          className="w-full rounded-2xl border border-[var(--glass-border)] bg-background/40 px-4 py-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">{text.split(/\s+/).filter(Boolean).length} words</span>
          <button type="button" className={btnPrimary} onClick={() => void check()} disabled={checking || text.trim().length < 20}>
            {checking ? <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" aria-hidden /> : null}
            {checking ? "Checking…" : article ? "Check again" : "Check my answer"}
          </button>
        </div>
        {checkError ? <p className="mt-2 text-sm text-destructive">{checkError}</p> : null}
      </div>

      {article && article.issues.length && !proceed ? (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden />
            {high.length ? "A few things could stop AI apps from using this" : "A few things would make this stronger"}
          </p>
          <ul className="mt-3 grid gap-3 text-sm">
            {article.issues.map((i) => (
              <li key={i.code + i.message} className="rounded-xl border border-[var(--glass-border)] bg-background/40 p-3">
                <p className="font-medium text-foreground">
                  {i.severity === "high" ? <span className="mr-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Important</span> : null}
                  {i.message}
                </p>
                {i.fix ? <p className="mt-1 text-muted-foreground">How to fix: {i.fix}</p> : null}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} onClick={() => { editor.current?.focus(); editor.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>
              Edit my answer
            </button>
            <button type="button" className={btn} onClick={() => setProceed(true)}>Use it anyway</button>
          </div>
        </div>
      ) : null}

      {article && proceed ? (
        <>
          {!article.issues.length ? (
            <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300"><Check className="h-4 w-4" aria-hidden /> Looks good. Here&apos;s how it will appear.</p>
          ) : null}
          <ArticlePreview article={article} />
          <PublishBar fix={fix} article={article} publishTo={publishTo} onPublished={() => void reload()} />
        </>
      ) : null}
    </div>
  );
}
