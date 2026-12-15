"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Lightbulb, Loader2, MessagesSquare, Send, X } from "lucide-react";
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
  PROFILE_LABEL,
  isFilled,
  profileValue,
  type Profile,
  type ProfileField,
  type SetupStepKey,
  MAX_SETUP_PROMPTS,
} from "./setup-api";

const PROFILE_FIELDS: ProfileField[] = ["canonicalName", "oneLiner", "category", "targetAudiences"];
const ASK_LINE: Record<ProfileField, string> = {
  canonicalName: "What's your brand name?",
  oneLiner: "What do you do, in one line? Imagine telling a friend.",
  category: "Which category are you in? Think of the shelf a shop would put you on.",
  targetAudiences: "Who buys from you? Separate them with commas.",
};
const PLACEHOLDER_LINE: Record<ProfileField, string> = {
  canonicalName: "Your brand name",
  oneLiner: "e.g. Handmade leather bags for travellers",
  category: "e.g. Leather goods",
  targetAudiences: "e.g. Travellers, gift buyers",
};

type Msg = { id: number; from: "ai" | "user"; text: string; kind?: "why" | "working" | "error" };
type Ask = { buttons: string[]; placeholder?: string };

const SKIP = "Skip this";

/**
 * Floatic AI setup chat. A guided conversation over the same steps and APIs as the
 * step-by-step setup: it asks, explains why, and saves each answer as it goes. Nothing
 * is invented; anything read from the website is shown back for the owner to confirm.
 */
export function SetupChat({ steps, onClose }: { steps: SetupStepKey[]; onClose: (changed: boolean) => void }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [draft, setDraft] = useState("");
  const [working, setWorking] = useState(false);
  const resolver = useRef<((answer: string) => void) | null>(null);
  const started = useRef(false);
  const changed = useRef(false);
  const seq = useRef(0);
  const bottom = useRef<HTMLDivElement>(null);

  const say = useCallback((text: string, kind?: Msg["kind"]) => {
    setMessages((m) => [...m, { id: ++seq.current, from: "ai", text, kind }]);
  }, []);

  const question = useCallback((a: Ask) => {
    setAsk(a);
    return new Promise<string>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const answer = (text: string) => {
    const t = text.trim();
    if (!t || !resolver.current) return;
    setMessages((m) => [...m, { id: ++seq.current, from: "user", text: t }]);
    setAsk(null);
    setDraft("");
    const r = resolver.current;
    resolver.current = null;
    r(t);
  };

  /** Run slow work with a "working on it" line, and report failures in plain words. */
  const work = useCallback(
    async <T,>(label: string, fn: () => Promise<T>): Promise<T | null> => {
      say(label, "working");
      setWorking(true);
      try {
        return await fn();
      } catch (e) {
        say(`Hmm, that didn't work: ${(e as Error).message}. You can try this step again later from the checklist.`, "error");
        return null;
      } finally {
        setWorking(false);
      }
    },
    [say]
  );

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, ask]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const intro = (step: SetupStepKey) => {
      say(STEP_COPY[step].title);
      say(STEP_COPY[step].why, "why");
    };

    async function profileStep() {
      say("Let's start with your name tag: who you are and what you do.");
      say(STEP_COPY.profile.why, "why");
      // Start from what we already know (profile + the name given at signup); never re-ask it.
      let p: Profile = await getProfile().catch(() => ({ canonicalName: "", oneLiner: "", category: "", targetAudiences: [] }));
      let missing = PROFILE_FIELDS.filter((f) => !isFilled(p, f));

      // Read the website by default for anything missing; the owner checks it after.
      if (missing.length) {
        const ok = await work("I'm reading your website to fill in the rest. This takes about a minute.", async () => {
          await readWebsiteIntoProfile();
          return true;
        });
        if (ok) {
          const fresh = await getProfile().catch(() => null);
          if (fresh) for (const f of PROFILE_FIELDS) if (!isFilled(p, f) && isFilled(fresh, f)) (p as Record<string, unknown>)[f] = fresh[f];
          missing = PROFILE_FIELDS.filter((f) => !isFilled(p, f));
        }
      }

      const known = PROFILE_FIELDS.filter((f) => isFilled(p, f));
      if (known.length) {
        say(`Here's what I have:\n${known.map((f) => `• ${PROFILE_LABEL[f]}: ${profileValue(p, f)}`).join("\n")}`);
      }

      // Ask only for what's still missing.
      for (const f of missing) {
        say(ASK_LINE[f]);
        const a = await question({ buttons: f === "canonicalName" ? [] : ["Skip"], placeholder: PLACEHOLDER_LINE[f] });
        if (a === "Skip") continue;
        p = f === "targetAudiences"
          ? { ...p, targetAudiences: a.split(",").map((s) => s.trim()).filter(Boolean) }
          : { ...p, [f]: a };
      }

      if (known.length) {
        const ok = await question({ buttons: ["Looks right", "Change something"] });
        if (ok === "Change something") {
          for (const f of known) {
            say(`${PROFILE_LABEL[f]}: “${profileValue(p, f)}”. Type a new one, or keep it.`);
            const a = await question({ buttons: ["Keep it"], placeholder: PLACEHOLDER_LINE[f] });
            if (a === "Keep it") continue;
            p = f === "targetAudiences"
              ? { ...p, targetAudiences: a.split(",").map((s) => s.trim()).filter(Boolean) }
              : { ...p, [f]: a };
          }
        }
      }

      if (!p.canonicalName.trim()) {
        say("I'll need at least your brand name. Let's come back to this one later.");
        return;
      }
      const saved = await work("Saving…", () => saveProfile(p).then(() => true));
      if (saved) {
        changed.current = true;
        say("Saved. AI apps now have a clear name tag for you.");
      }
    }

    async function competitorsStep() {
      intro("competitors");
      say("Type their websites, separated by commas.");
      for (let attempt = 0; attempt < 3; attempt++) {
        const text = await question({ buttons: [SKIP], placeholder: "rival-one.com, rival-two.com" });
        if (text === SKIP) return;
        const domains = extractDomains(text);
        if (!domains.length) {
          say("I couldn't spot a website in that. Try something like rival.com.");
          continue;
        }
        const added: string[] = [];
        await work(`Adding ${domains.length === 1 ? domains[0] : `${domains.length} competitors`}…`, async () => {
          for (const d of domains) {
            try {
              await addCompetitor(d);
              added.push(d);
            } catch {
              /* reported below */
            }
          }
        });
        if (added.length) {
          changed.current = true;
          say(`Added ${added.join(", ")}.${added.length < domains.length ? ` I couldn't add ${domains.filter((d) => !added.includes(d)).join(", ")}.` : ""}`);
          return;
        }
        say("I couldn't add those. Double-check the websites and try again.");
      }
    }

    async function factsStep() {
      intro("facts");
      let facts = await listFactsToReview().catch(() => []);
      if (!facts.length) {
        const r = await work("I'm reading your website for prices, plans and company details. This can take a couple of minutes.", () => suggestFacts());
        if (r?.siteError) say(`I couldn't read every page (${r.siteError}), but here's what I found.`);
        facts = await listFactsToReview().catch(() => []);
      }
      if (!facts.length) {
        say("I didn't find facts I could check. Tell me one that matters, like “Starting price: ₹999”.");
        const own = await question({ buttons: [SKIP], placeholder: "Label: value" });
        if (own === SKIP) return;
        const [label, ...rest] = own.split(":");
        const value = rest.join(":").trim();
        if (label.trim() && value) {
          const ok = await work("Saving…", () => addFact(label.trim(), value).then(() => true));
          if (ok) {
            changed.current = true;
            say("Saved. We'll watch for any AI that gets this wrong.");
          }
        } else {
          say("I need it as “label: value”. You can add facts any time under Brand facts.");
        }
        return;
      }
      say(`I found ${facts.length} fact${facts.length === 1 ? "" : "s"}. Tell me if each one is true.`);
      let confirmed = 0;
      for (const f of facts.slice(0, 8)) {
        say(`${f.label}: “${f.value}”${f.sourceQuote ? `\n(from your site: “${f.sourceQuote.slice(0, 140)}”)` : ""}`);
        const a = await question({ buttons: ["Yes, true", "No, fix it", "Not sure"] });
        if (a === "Yes, true") {
          if (await work("Saving…", () => confirmFact(f.id).then(() => true))) confirmed++;
        } else if (a === "No, fix it") {
          const v = await question({ buttons: ["Skip"], placeholder: `The right ${f.label.toLowerCase()}` });
          if (v !== "Skip" && (await work("Saving…", () => confirmFact(f.id, v).then(() => true)))) confirmed++;
        }
      }
      if (confirmed) changed.current = true;
      say(confirmed ? `Saved ${confirmed} fact${confirmed === 1 ? "" : "s"}.` : "No problem, you can review these later under Brand facts.");
    }

    async function promptsStep() {
      intro("prompts");
      const list = await work("Thinking of questions your buyers ask…", () => suggestPrompts());
      if (!list) return;
      if (list.length) {
        say(list.slice(0, MAX_SETUP_PROMPTS).map((p, i) => `${i + 1}. ${p.query}`).join("\n"));
      }
      let added = 0;
      const topLabel = `Track the top ${MAX_SETUP_PROMPTS}`;
      say(
        list.length
          ? `You can track up to ${MAX_SETUP_PROMPTS} for now. Tap “${topLabel}”, or type your own question.`
          : `Type a question your customers might ask an AI (up to ${MAX_SETUP_PROMPTS}).`
      );
      while (added < MAX_SETUP_PROMPTS) {
        const left = MAX_SETUP_PROMPTS - added;
        const buttons = list.length && added === 0 ? [topLabel, "Done"] : ["Done"];
        const a = await question({ buttons, placeholder: `Or type your own question (${left} left)` });
        if (a === "Done" || a === SKIP) break;
        if (a === topLabel) {
          const pick = list.slice(0, left);
          await work(`Adding ${pick.length} questions…`, async () => {
            for (const p of pick) {
              await addPrompt({ query: p.query, set: p.set, reason: p.reason, footer: p.footer, suggested: true });
              added++;
            }
          });
          break;
        }
        if (a.length < 5) {
          say("That's a bit short for a question. Try a full one.");
          continue;
        }
        if (await work("Adding…", () => addPrompt({ query: a, suggested: false }).then(() => true))) {
          added++;
          if (added < MAX_SETUP_PROMPTS) say(`Added. ${MAX_SETUP_PROMPTS - added} left: another one, or tap Done.`);
        }
      }
      if (added >= MAX_SETUP_PROMPTS) say(`That's ${MAX_SETUP_PROMPTS}, the most for now. You can add more later under Prompts.`);
      if (added) {
        changed.current = true;
        say(`Tracking ${added} question${added === 1 ? "" : "s"}.`);
      }
    }

    async function actionStep(step: "crawler" | "run") {
      intro(step);
      const yes = step === "crawler" ? "Yes, check it" : "Start measuring";
      const a = await question({ buttons: [yes, SKIP] });
      if (a === SKIP) return;
      if (step === "crawler") {
        if (await work("Starting the check…", () => startCrawlerCheck().then(() => true))) {
          changed.current = true;
          say("Started! Results appear under Crawler check in a few minutes.");
        }
      } else {
        const r = await work("Asking the AI apps…", () => startFirstRun());
        if (r) {
          changed.current = true;
          say(r.alreadyRunning ? "A measurement is already running. Results show on the overview as they arrive." : `Started${r.plannedCalls ? ` (${r.plannedCalls} answers to collect)` : ""}! Results show on the overview as they arrive.`);
        }
      }
    }

    (async () => {
      say("Hi! I'm Floatic AI. I'll ask a few quick questions to set things up, and tell you why each one matters. You can skip anything.");
      for (const step of steps) {
        if (step === "profile") await profileStep();
        else if (step === "competitors") await competitorsStep();
        else if (step === "facts") await factsStep();
        else if (step === "prompts") await promptsStep();
        else await actionStep(step);
      }
      say("All done! Anything you skipped stays on the checklist, so you can finish it any time.");
      await question({ buttons: ["Close"] });
      onClose(true);
    })();
  }, [steps, say, question, work, onClose]);

  return (
    <div className="flex h-[min(72vh,640px)] flex-col">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-primary">
            <MessagesSquare className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <div className="text-sm font-semibold text-foreground">Floatic AI</div>
            <div className="text-xs text-muted-foreground">Setting up AI Visibility with you</div>
          </div>
        </div>
        <button type="button" onClick={() => onClose(changed.current)} aria-label="Close" className="rounded-lg p-1 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto pr-1" aria-live="polite">
        {messages.map((m) =>
          m.from === "user" ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[80%] whitespace-pre-line rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm text-primary-foreground">{m.text}</div>
            </div>
          ) : m.kind === "why" ? (
            <div key={m.id} className="flex max-w-[88%] gap-2 rounded-2xl border border-sky-500/25 bg-sky-500/[0.08] px-3.5 py-2 text-sm text-foreground/85">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-sky-500 dark:text-sky-400" aria-hidden />
              <span><span className="font-semibold text-foreground">Why: </span>{m.text}</span>
            </div>
          ) : (
            <div
              key={m.id}
              className={`max-w-[88%] whitespace-pre-line rounded-2xl rounded-bl-md px-3.5 py-2 text-sm ${
                m.kind === "error"
                  ? "border border-destructive/30 bg-destructive/10 text-destructive"
                  : m.kind === "working"
                    ? "bg-[var(--glass-hover)] text-muted-foreground"
                    : "bg-[var(--glass-hover)] text-foreground"
              }`}
            >
              {m.text}
            </div>
          )
        )}
        {working ? (
          <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Working…
          </div>
        ) : null}
        <div ref={bottom} />
      </div>

      {ask ? (
        <div className="mt-3 space-y-2">
          {ask.buttons.length ? (
            <div className="flex flex-wrap gap-2">
              {ask.buttons.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => answer(b)}
                  className="rounded-full border border-primary/40 px-3.5 py-1.5 text-sm font-medium text-primary hover:bg-primary/10"
                >
                  {b}
                </button>
              ))}
            </div>
          ) : null}
          {ask.placeholder ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                answer(draft);
              }}
              className="flex gap-2"
            >
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={ask.placeholder}
                className="flex-1 rounded-xl border border-[var(--glass-border)] bg-background/40 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              <button type="submit" disabled={!draft.trim()} aria-label="Send" className="rounded-xl bg-primary px-3.5 text-primary-foreground disabled:opacity-50">
                <Send className="h-4 w-4" />
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
