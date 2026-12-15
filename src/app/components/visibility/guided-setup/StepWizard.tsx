"use client";

import { useEffect, useState } from "react";
import { Check, Lightbulb, Loader2, Plus, X } from "lucide-react";
import {
  STEP_COPY,
  addCompetitor,
  addFact,
  addPrompt,
  confirmFact,
  extractDomains,
  getProfile,
  listFactsToReview,
  readWebsiteIntoProfile,
  saveProfile,
  startCrawlerCheck,
  startFirstRun,
  suggestFacts,
  suggestPrompts,
  type Fact,
  type Profile,
  type SetupStepKey,
  type SuggestedPrompt,
} from "./setup-api";

const INPUT =
  "w-full rounded-xl border border-[var(--glass-border)] bg-background/40 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";
const PRIMARY =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const SECONDARY =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--glass-border)] px-4 py-2.5 text-sm font-medium text-foreground hover:bg-[var(--glass-hover)] disabled:opacity-50";

type StepProps = { onDone: () => void; onSkip: () => void };

function Why({ step }: { step: SetupStepKey }) {
  return (
    <div className="flex gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-3 text-sm text-foreground/85">
      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden />
      <p>
        <span className="font-semibold text-foreground">Why we ask: </span>
        {STEP_COPY[step].why}
      </p>
    </div>
  );
}

function Footer({ busy, primary, onPrimary, onSkip, disabled }: { busy?: boolean; primary: string; onPrimary: () => void; onSkip: () => void; disabled?: boolean }) {
  return (
    <div className="mt-5 flex items-center justify-between gap-3">
      <button type="button" onClick={onSkip} className="text-sm text-muted-foreground hover:text-foreground">
        Skip for now
      </button>
      <button type="button" onClick={onPrimary} disabled={busy || disabled} className={PRIMARY}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        {primary}
      </button>
    </div>
  );
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null;
}

/* ---------------- profile ---------------- */

function ProfileStep({ onDone, onSkip }: StepProps) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getProfile()
      .then((p) => setProfile(p ?? { canonicalName: "", oneLiner: "", category: "", targetAudiences: [] }))
      .catch(() => setProfile({ canonicalName: "", oneLiner: "", category: "", targetAudiences: [] }))
      .finally(() => setLoading(false));
  }, []);

  async function readSite() {
    setReading(true);
    setError(null);
    try {
      await readWebsiteIntoProfile();
      setProfile(await getProfile());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  }

  async function save() {
    if (!profile?.canonicalName.trim()) {
      setError("Add your brand name first.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveProfile(profile);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (loading || !profile) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const set = (patch: Partial<Profile>) => setProfile({ ...profile, ...patch });

  return (
    <>
      <button type="button" onClick={() => void readSite()} disabled={reading} className={`${SECONDARY} mb-4 w-full`}>
        {reading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        {reading ? "Reading your website… (about a minute)" : "Fill this in from my website"}
      </button>
      <div className="grid gap-3">
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium text-foreground">Brand name</span>
          <input className={INPUT} value={profile.canonicalName} onChange={(e) => set({ canonicalName: e.target.value })} placeholder="Acme" />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium text-foreground">What you do, in one line</span>
          <input className={INPUT} value={profile.oneLiner} onChange={(e) => set({ oneLiner: e.target.value })} placeholder="Handmade leather bags for travellers" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium text-foreground">Category</span>
            <input className={INPUT} value={profile.category} onChange={(e) => set({ category: e.target.value })} placeholder="Leather goods" />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium text-foreground">Who buys from you</span>
            <input
              className={INPUT}
              value={profile.targetAudiences.join(", ")}
              onChange={(e) => set({ targetAudiences: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
              placeholder="Travellers, gift buyers"
            />
          </label>
        </div>
      </div>
      <ErrorLine error={error} />
      <Footer busy={saving} primary="Save and continue" onPrimary={() => void save()} onSkip={onSkip} />
    </>
  );
}

/* ---------------- competitors ---------------- */

function CompetitorsStep({ onDone, onSkip }: StepProps) {
  const [rows, setRows] = useState<string[]>(["", "", ""]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const domains = extractDomains(rows.join(" "));
    if (!domains.length) {
      setError("Add at least one competitor's website, like rival.com.");
      return;
    }
    setSaving(true);
    setError(null);
    const failed: string[] = [];
    for (const d of domains) {
      try {
        await addCompetitor(d);
      } catch {
        failed.push(d);
      }
    }
    setSaving(false);
    if (failed.length === domains.length) {
      setError("We couldn't add those. Check the websites and try again.");
      return;
    }
    if (failed.length) setError(`Added the rest, but not: ${failed.join(", ")}`);
    onDone();
  }

  return (
    <>
      <div className="grid gap-2.5">
        {rows.map((v, i) => (
          <input
            key={i}
            className={INPUT}
            value={v}
            onChange={(e) => setRows(rows.map((r, j) => (j === i ? e.target.value : r)))}
            placeholder={["rival-one.com", "rival-two.com", "rival-three.com"][i] ?? "another-rival.com"}
          />
        ))}
        {rows.length < 8 ? (
          <button type="button" onClick={() => setRows([...rows, ""])} className="inline-flex items-center gap-1.5 self-start text-sm text-primary hover:underline">
            <Plus className="h-4 w-4" aria-hidden /> Add another
          </button>
        ) : null}
      </div>
      <ErrorLine error={error} />
      <Footer busy={saving} primary="Add competitors" onPrimary={() => void save()} onSkip={onSkip} />
    </>
  );
}

/* ---------------- facts ---------------- */

function FactsStep({ onDone, onSkip }: StepProps) {
  const [facts, setFacts] = useState<Fact[] | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [decided, setDecided] = useState<Record<string, "yes" | "skip">>({});
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [own, setOwn] = useState({ label: "", value: "" });

  useEffect(() => {
    listFactsToReview().then(setFacts).catch(() => setFacts([]));
  }, []);

  async function readSite() {
    setReading(true);
    setError(null);
    try {
      const r = await suggestFacts();
      if (r.siteError) setError(`We couldn't read every page: ${r.siteError}`);
      setFacts(await listFactsToReview());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      for (const f of facts ?? []) {
        if (decided[f.id] !== "yes") continue;
        const edited = edits[f.id]?.trim();
        await confirmFact(f.id, edited && edited !== f.value ? edited : undefined);
      }
      if (own.label.trim() && own.value.trim()) await addFact(own.label.trim(), own.value.trim());
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const anyChosen = Object.values(decided).includes("yes") || (own.label.trim() && own.value.trim());

  return (
    <>
      {facts === null ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : facts.length === 0 ? (
        <button type="button" onClick={() => void readSite()} disabled={reading} className={`${SECONDARY} w-full`}>
          {reading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          {reading ? "Reading your website for facts… (can take a couple of minutes)" : "Find my facts on my website"}
        </button>
      ) : (
        <ul className="grid max-h-[42vh] gap-2 overflow-y-auto pr-1">
          {facts.map((f) => (
            <li key={f.id} className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] p-3">
              <div className="text-xs font-medium text-muted-foreground">{f.label}</div>
              <input className={`${INPUT} mt-1.5`} value={edits[f.id] ?? f.value} onChange={(e) => setEdits({ ...edits, [f.id]: e.target.value })} />
              {f.sourceQuote ? <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">From your site: “{f.sourceQuote}”</p> : null}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setDecided({ ...decided, [f.id]: "yes" })}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold ${decided[f.id] === "yes" ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "border-[var(--glass-border)] text-foreground"}`}
                >
                  {decided[f.id] === "yes" ? "✓ True" : "That's true"}
                </button>
                <button
                  type="button"
                  onClick={() => setDecided({ ...decided, [f.id]: "skip" })}
                  className={`rounded-lg border px-3 py-1 text-xs ${decided[f.id] === "skip" ? "border-foreground/30 text-foreground" : "border-[var(--glass-border)] text-muted-foreground"}`}
                >
                  Not sure, skip
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1.4fr]">
        <input className={INPUT} value={own.label} onChange={(e) => setOwn({ ...own, label: e.target.value })} placeholder="Add your own, e.g. Starting price" />
        <input className={INPUT} value={own.value} onChange={(e) => setOwn({ ...own, value: e.target.value })} placeholder="₹999 per month" />
      </div>
      <ErrorLine error={error} />
      <Footer busy={saving} primary="Save facts" onPrimary={() => void save()} onSkip={onSkip} disabled={!anyChosen} />
    </>
  );
}

/* ---------------- prompts ---------------- */

function PromptsStep({ onDone, onSkip }: StepProps) {
  const [list, setList] = useState<SuggestedPrompt[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [custom, setCustom] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    suggestPrompts()
      .then((p) => {
        setList(p);
        setPicked(new Set(p.slice(0, 8).map((_, i) => i)));
      })
      .catch((e) => {
        setError((e as Error).message);
        setList([]);
      });
  }, []);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      for (const i of picked) {
        const p = list![i];
        await addPrompt({ query: p.query, set: p.set, reason: p.reason, footer: p.footer, suggested: true });
      }
      for (const q of custom.split("\n").map((s) => s.trim()).filter((s) => s.length >= 5)) {
        await addPrompt({ query: q, suggested: false });
      }
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const toggle = (i: number) => {
    const next = new Set(picked);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setPicked(next);
  };

  return (
    <>
      {list === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Thinking of questions your buyers ask…
        </p>
      ) : (
        <ul className="grid max-h-[40vh] gap-1.5 overflow-y-auto pr-1">
          {list.map((p, i) => (
            <li key={p.query}>
              <button
                type="button"
                onClick={() => toggle(i)}
                className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-sm ${picked.has(i) ? "border-primary/50 bg-primary/10 text-foreground" : "border-[var(--glass-border)] text-muted-foreground"}`}
              >
                <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${picked.has(i) ? "border-primary bg-primary text-primary-foreground" : "border-[var(--glass-border)]"}`}>
                  {picked.has(i) ? <Check className="h-3 w-3" aria-hidden /> : null}
                </span>
                {p.query}
              </button>
            </li>
          ))}
        </ul>
      )}
      <textarea
        className={`${INPUT} mt-3 min-h-[64px]`}
        value={custom}
        onChange={(e) => setCustom(e.target.value)}
        placeholder="Add your own questions, one per line"
      />
      <ErrorLine error={error} />
      <Footer
        busy={saving}
        primary={`Track ${picked.size + custom.split("\n").filter((s) => s.trim().length >= 5).length} questions`}
        onPrimary={() => void save()}
        onSkip={onSkip}
        disabled={picked.size === 0 && !custom.trim()}
      />
    </>
  );
}

/* ---------------- crawler + run ---------------- */

function ActionStep({ step, onDone, onSkip }: StepProps & { step: "crawler" | "run" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    try {
      if (step === "crawler") {
        await startCrawlerCheck();
        setResult("Started! It runs in the background; results appear under Crawler check in a few minutes.");
      } else {
        const r = await startFirstRun();
        setResult(
          r.alreadyRunning
            ? "A measurement is already running. Results show on this page as they come in."
            : `Started! We're asking the AI apps your questions${r.plannedCalls ? ` (${r.plannedCalls} answers)` : ""}. Results show on this page as they come in.`
        );
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {result ? (
        <div className="flex gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {result}
        </div>
      ) : null}
      <ErrorLine error={error} />
      {result ? (
        <div className="mt-5 flex justify-end">
          <button type="button" onClick={onDone} className={PRIMARY}>Continue</button>
        </div>
      ) : (
        <Footer busy={busy} primary={step === "crawler" ? "Run the check" : "Start measuring"} onPrimary={() => void go()} onSkip={onSkip} />
      )}
    </>
  );
}

/* ---------------- wizard shell ---------------- */

export function StepWizard({ steps, onClose }: { steps: SetupStepKey[]; onClose: (changed: boolean) => void }) {
  const [index, setIndex] = useState(0);
  const [changed, setChanged] = useState(false);
  const step = steps[index];

  const next = (didSomething: boolean) => {
    if (didSomething) setChanged(true);
    setIndex((i) => i + 1);
  };

  return (
    <div className="flex flex-col">
      <div className="mb-4 flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground">
          {step ? `Step ${index + 1} of ${steps.length}` : "All done"}
        </span>
        <button type="button" onClick={() => onClose(changed)} aria-label="Close" className="rounded-lg p-1 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-muted/50">
        <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${(Math.min(index, steps.length) / Math.max(1, steps.length)) * 100}%` }} />
      </div>

      {step ? (
        <>
          <h2 className="text-lg font-semibold text-foreground">{STEP_COPY[step].title}</h2>
          <div className="mb-4 mt-2">
            <Why step={step} />
          </div>
          {step === "profile" ? <ProfileStep key={step} onDone={() => next(true)} onSkip={() => next(false)} /> : null}
          {step === "competitors" ? <CompetitorsStep key={step} onDone={() => next(true)} onSkip={() => next(false)} /> : null}
          {step === "facts" ? <FactsStep key={step} onDone={() => next(true)} onSkip={() => next(false)} /> : null}
          {step === "prompts" ? <PromptsStep key={step} onDone={() => next(true)} onSkip={() => next(false)} /> : null}
          {step === "crawler" || step === "run" ? <ActionStep key={step} step={step} onDone={() => next(true)} onSkip={() => next(false)} /> : null}
        </>
      ) : (
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Check className="h-6 w-6" aria-hidden />
          </div>
          <h2 className="text-lg font-semibold text-foreground">You&apos;re all set up</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Anything you skipped stays on the checklist, so you can finish it any time.
          </p>
          <button type="button" onClick={() => onClose(true)} className={`${PRIMARY} mt-5`}>Done</button>
        </div>
      )}
    </div>
  );
}
