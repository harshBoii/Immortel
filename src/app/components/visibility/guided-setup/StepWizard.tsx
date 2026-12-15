"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Globe, Lightbulb, Loader2, Plus, X } from "lucide-react";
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
  PROFILE_LABEL,
  isFilled,
  profileValue,
  type Profile,
  type ProfileField,
  type SetupStepKey,
  type SuggestedPrompt,
  MAX_SETUP_PROMPTS,
} from "./setup-api";

const INPUT =
  "w-full rounded-xl border border-[var(--glass-border)] bg-background/40 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";
const PRIMARY =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50";

type StepProps = { onDone: () => void; onSkip: () => void };

function Why({ step }: { step: SetupStepKey }) {
  return (
    <div className="flex gap-2.5 rounded-xl border border-sky-500/25 bg-sky-500/[0.08] px-3.5 py-3 text-sm text-foreground/85">
      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-sky-500 dark:text-sky-400" aria-hidden />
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

/** The "we read your website" panel: prominent, with live status and a re-read action. */
function WebsitePanel({ state, onRead, idleText }: { state: "idle" | "reading" | "done" | "failed"; onRead: () => void; idleText: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary">
          {state === "reading" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : state === "done" ? <Check className="h-4 w-4" aria-hidden /> : <Globe className="h-4 w-4" aria-hidden />}
        </span>
        <div className="min-w-0 text-sm">
          <div className="font-semibold text-foreground">
            {state === "reading" ? "Reading your website…" : state === "done" ? "Filled in from your website" : state === "failed" ? "Couldn't read your website" : idleText}
          </div>
          <div className="text-xs text-muted-foreground">
            {state === "reading" ? "About a minute. You can type below meanwhile; we won't overwrite it." : state === "done" ? "Check it and edit anything that's off." : state === "failed" ? "Fill it in below, or try again." : "We'll fill in what we can; you just check it."}
          </div>
        </div>
      </div>
      {state !== "reading" ? (
        <button type="button" onClick={onRead} className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
          {state === "done" ? "Read again" : state === "failed" ? "Try again" : "Read my website"}
        </button>
      ) : null}
    </div>
  );
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null;
}

/* ---------------- profile ---------------- */

function ProfileStep({ onDone, onSkip }: StepProps) {
  const [profile, setProfile] = useState<Profile | null>(null);
  // Fields we already had when the step opened are shown, not asked; "Edit" reopens one.
  const [asking, setAsking] = useState<Set<ProfileField>>(new Set());
  const [site, setSite] = useState<"idle" | "reading" | "done" | "failed">("idle");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoRead = useRef(false);

  const readSite = useCallback(async () => {
    setSite("reading");
    setError(null);
    try {
      await readWebsiteIntoProfile();
      const fresh = await getProfile();
      // Fill only what's still empty: anything typed meanwhile wins.
      setProfile((cur) => {
        if (!cur) return fresh;
        const merged = { ...cur };
        for (const f of PROFILE_FIELDS) if (!isFilled(cur, f) && isFilled(fresh, f)) (merged as Record<string, unknown>)[f] = fresh[f];
        return merged;
      });
      setSite("done");
    } catch {
      setSite("failed");
    }
  }, []);

  useEffect(() => {
    getProfile()
      .catch(() => ({ canonicalName: "", oneLiner: "", category: "", targetAudiences: [] }) as Profile)
      .then((p) => {
        setProfile(p);
        const missing = PROFILE_FIELDS.filter((f) => !isFilled(p, f));
        setAsking(new Set(missing));
        // Read the website by default whenever something is missing.
        if (missing.length && !autoRead.current) {
          autoRead.current = true;
          void readSite();
        }
      });
  }, [readSite]);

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

  if (!profile) return <p className="text-sm text-muted-foreground">Loading what we already know…</p>;
  const set = (patch: Partial<Profile>) => setProfile({ ...profile, ...patch });
  const known = PROFILE_FIELDS.filter((f) => !asking.has(f));

  const input = (f: ProfileField) => (
    <label key={f} className="grid gap-1.5 text-sm">
      <span className="font-medium text-foreground">{f === "oneLiner" ? "What you do, in one line" : PROFILE_LABEL[f]}</span>
      <input
        className={INPUT}
        value={profileValue(profile, f)}
        onChange={(e) =>
          set(
            f === "targetAudiences"
              ? { targetAudiences: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) }
              : ({ [f]: e.target.value } as Partial<Profile>)
          )
        }
        placeholder={PLACEHOLDER[f]}
      />
    </label>
  );

  return (
    <>
      {known.length ? (
        <div className="mb-4 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] p-3.5">
          <div className="mb-2 text-xs font-medium text-muted-foreground">We already have this</div>
          <dl className="grid gap-1.5 text-sm">
            {known.map((f) => (
              <div key={f} className="flex items-baseline justify-between gap-3">
                <dt className="shrink-0 text-muted-foreground">{PROFILE_LABEL[f]}</dt>
                <dd className="flex min-w-0 items-baseline gap-2">
                  <span className="truncate text-foreground">{profileValue(profile, f)}</span>
                  <button type="button" onClick={() => setAsking(new Set([...asking, f]))} className="shrink-0 text-xs text-primary hover:underline">
                    Edit
                  </button>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {asking.size || site !== "idle" ? <WebsitePanel state={site} onRead={() => void readSite()} idleText="Fill this in from my website" /> : null}
      {asking.size ? <div className="grid gap-3">{PROFILE_FIELDS.filter((f) => asking.has(f)).map(input)}</div> : null}
      {!asking.size ? <p className="text-sm text-muted-foreground">That&apos;s everything we need here. Looks right?</p> : null}
      <ErrorLine error={error} />
      <Footer busy={saving} primary={asking.size ? "Save and continue" : "Looks right, continue"} onPrimary={() => void save()} onSkip={onSkip} disabled={site === "reading" && !profile.canonicalName.trim()} />
    </>
  );
}

const PROFILE_FIELDS: ProfileField[] = ["canonicalName", "oneLiner", "category", "targetAudiences"];
const PLACEHOLDER: Record<ProfileField, string> = {
  canonicalName: "Acme",
  oneLiner: "Handmade leather bags for travellers",
  category: "Leather goods",
  targetAudiences: "Travellers, gift buyers",
};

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
  const [site, setSite] = useState<"idle" | "reading" | "done" | "failed">("idle");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [own, setOwn] = useState({ label: "", value: "" });
  const autoRead = useRef(false);

  const readSite = useCallback(async () => {
    setSite("reading");
    setError(null);
    try {
      const r = await suggestFacts();
      if (r.siteError) setError(`We couldn't read every page: ${r.siteError}`);
      setFacts(await listFactsToReview());
      setSite("done");
    } catch {
      setSite("failed");
    }
  }, []);

  useEffect(() => {
    listFactsToReview()
      .catch(() => [] as Fact[])
      .then((list) => {
        setFacts(list);
        // Nothing to review yet: read the website by default.
        if (!list.length && !autoRead.current) {
          autoRead.current = true;
          void readSite();
        }
      });
  }, [readSite]);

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
      <WebsitePanel state={site} onRead={() => void readSite()} idleText="Find my facts on my website" />
      {facts === null ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : facts.length === 0 ? (
        site === "reading" ? (
          <p className="text-sm text-muted-foreground">Looking for prices, plans and company details. This can take a couple of minutes.</p>
        ) : (
          <p className="text-sm text-muted-foreground">No facts to check yet. Add one of your own below.</p>
        )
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
        setPicked(new Set(p.slice(0, MAX_SETUP_PROMPTS).map((_, i) => i)));
      })
      .catch((e) => {
        setError((e as Error).message);
        setList([]);
      });
  }, []);

  const customLines = custom.split("\n").map((s) => s.trim()).filter((s) => s.length >= 5);
  const total = picked.size + customLines.length;
  const full = total >= MAX_SETUP_PROMPTS;

  async function save() {
    if (total > MAX_SETUP_PROMPTS) {
      setError(`Pick up to ${MAX_SETUP_PROMPTS} questions. Untick some, or remove a line you typed.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      for (const i of picked) {
        const p = list![i];
        await addPrompt({ query: p.query, set: p.set, reason: p.reason, footer: p.footer, suggested: true });
      }
      for (const q of customLines) {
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
    else if (!full) next.add(i);
    setPicked(next);
  };

  return (
    <>
      {list === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Thinking of questions your buyers ask…
        </p>
      ) : (
        <>
        <div className="mb-2 flex items-baseline justify-between gap-3 text-xs">
          <span className="text-muted-foreground">Pick up to {MAX_SETUP_PROMPTS}. You can add more later under Prompts.</span>
          <span className={`shrink-0 font-semibold tabular-nums ${full ? "text-primary" : "text-muted-foreground"}`}>
            {Math.min(total, MAX_SETUP_PROMPTS)} of {MAX_SETUP_PROMPTS} picked
          </span>
        </div>
        <ul className="grid max-h-[40vh] gap-1.5 overflow-y-auto pr-1">
          {list.map((p, i) => (
            <li key={p.query}>
              <button
                type="button"
                onClick={() => toggle(i)}
                disabled={!picked.has(i) && full}
                className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-45 ${picked.has(i) ? "border-primary/50 bg-primary/10 text-foreground" : "border-[var(--glass-border)] text-muted-foreground"}`}
              >
                <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${picked.has(i) ? "border-primary bg-primary text-primary-foreground" : "border-[var(--glass-border)]"}`}>
                  {picked.has(i) ? <Check className="h-3 w-3" aria-hidden /> : null}
                </span>
                {p.query}
              </button>
            </li>
          ))}
        </ul>
        </>
      )}
      <textarea
        className={`${INPUT} mt-3 min-h-[64px]`}
        value={custom}
        onChange={(e) => setCustom(e.target.value)}
        placeholder={full && !custom.trim() ? `You've picked ${MAX_SETUP_PROMPTS}. Untick one to add your own.` : "Add your own questions, one per line"}
        disabled={full && !custom.trim()}
      />
      <ErrorLine error={error} />
      <Footer
        busy={saving}
        primary={`Track ${total} question${total === 1 ? "" : "s"}`}
        onPrimary={() => void save()}
        onSkip={onSkip}
        disabled={total === 0 || total > MAX_SETUP_PROMPTS}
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
