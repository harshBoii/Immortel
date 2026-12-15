import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { GuidedSetup } from "./guided-setup/GuidedSetup";
import type { SetupStepKey } from "./guided-setup/setup-api";

export type Step = { key: string; title: string; detail: string; done: boolean; href: string; cta: string; optional?: boolean };

/**
 * Getting started with AI Visibility — the order a new company sets things up in. Every step is done in the
 * product (profile from the website, competitors, facts from the website, suggested prompts, crawler check,
 * first run). Shown until the required steps are done.
 */
export async function getSetupSteps(companyId: string): Promise<Step[]> {
  const [be, rivals, facts, toReview, prompts, audit, batch, site] = await Promise.all([
    prisma.brandEntity.findUnique({ where: { companyId }, select: { canonicalName: true, oneLiner: true } }),
    prisma.companyRival.count({ where: { companyId } }),
    prisma.brandFact.count({ where: { companyId, confirmed: true, validTo: null } }),
    prisma.brandFact.count({ where: { companyId, confirmed: false, validTo: null } }),
    prisma.prompt.count({ where: { companyId, isActive: true } }),
    prisma.crawlerAudit.findFirst({ where: { companyId, status: "DONE" }, select: { id: true } }),
    prisma.runBatch.findFirst({ where: { companyId }, select: { id: true } }),
    prisma.site.findFirst({ where: { companyId }, select: { status: true } }),
  ]);
  const steps: Step[] = [
    { key: "profile", title: "Company profile", detail: be?.canonicalName ? `${be.canonicalName}${be.oneLiner ? ` — ${be.oneLiner}` : ""}` : "Fill it in from your website: name, category, products, audiences.", done: Boolean(be?.canonicalName), href: "/geo/data-mine", cta: "Open Data Mine" },
    { key: "competitors", title: "Competitors", detail: rivals ? `${rivals} added` : "Add the brands buyers compare you with (by website).", done: rivals > 0, href: "/geo/data-mine", cta: "Add competitors" },
    { key: "facts", title: "Brand facts", detail: facts ? `${facts} confirmed${toReview ? ` · ${toReview} to review` : ""}` : toReview ? `${toReview} suggested — confirm the right ones` : "Read your website for prices, free plan and company details, then confirm.", done: facts > 0, href: "/visibility/facts", cta: toReview ? "Review facts" : "Read my website" },
    { key: "prompts", title: "Prompts to track", detail: prompts ? `${prompts} active` : "Pick the questions buyers ask AI in your category.", done: prompts >= 5, href: "/visibility/prompts", cta: "Suggest prompts" },
    { key: "crawler", title: "AI crawler check", detail: audit ? "Done" : "See whether GPTBot, ClaudeBot and PerplexityBot can read your pages.", done: Boolean(audit), href: "/visibility/crawler", cta: "Run check" },
    { key: "run", title: "First measurement", detail: batch ? "Done" : "Ask the engines your prompts (a few rupees per run) — use “Run now” above.", done: Boolean(batch), href: "/", cta: "Run now ↑" },
    { key: "widget", title: "Ask AI on your site", detail: site ? `Widget ${site.status.toLowerCase()}` : "Optional: real engine answers in your site's footer, with lead capture.", done: site?.status === "LIVE", href: "/ask-ai/setup", cta: "Set up", optional: true },
  ];
  return steps;
}

/** Run now is only useful once everything before the first measurement is set up. */
export function readyToMeasure(steps: Step[]): boolean {
  return steps.filter((s) => !s.optional && s.key !== "run").every((s) => s.done);
}

export function SetupChecklist({ steps }: { steps: Step[] }) {
  const required = steps.filter((s) => !s.optional);
  const doneCount = required.filter((s) => s.done).length;
  if (doneCount === required.length) return null;
  const next = steps.find((s) => !s.done && !s.optional);
  return (
    <section className="mb-5 rounded-xl border border-primary/25 bg-primary/[0.03] p-4" data-testid="setup-checklist">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">Set up AI Visibility</h2>
        <span className="text-xs text-muted-foreground">{doneCount} of {required.length} done</span>
      </div>
      <GuidedSetup steps={steps.filter((s) => !s.optional).map((s) => ({ key: s.key as SetupStepKey, done: s.done }))} />
      <ol className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {steps.map((s, i) => (
          <li key={s.key} className={`flex items-start gap-3 rounded-lg border p-3 ${s === next ? "border-primary/40 bg-background/60" : "border-[var(--glass-border)] bg-[var(--glass)]"}`}>
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${s.done ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-foreground/10 text-foreground/70"}`}>{s.done ? "✓" : i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">{s.title}{s.optional ? <span className="ml-1 text-[11px] font-normal text-muted-foreground">optional</span> : null}</p>
              <p className="truncate text-xs text-muted-foreground" title={s.detail}>{s.detail}</p>
            </div>
            {!s.done && s.key !== "run" ? <Link href={s.href} className={`shrink-0 text-xs font-medium ${s === next ? "text-primary" : "text-muted-foreground"} hover:underline`}>{s.cta}</Link> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
