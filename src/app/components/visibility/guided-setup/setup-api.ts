// Shared steps for guided setup. Both modes (step-by-step modals and the Floatic AI chat)
// use exactly these calls, so they always save the same data through the same product APIs.

export type SetupStepKey = "profile" | "competitors" | "facts" | "prompts" | "crawler" | "run";

export type SetupStepState = { key: SetupStepKey; done: boolean };

/** Title + a short, friendly "why we ask" for every step (written so anyone gets it). */
export const STEP_COPY: Record<SetupStepKey, { title: string; why: string }> = {
  profile: {
    title: "Tell AI who you are",
    why: "AI apps introduce businesses using what they can find. A clear name and one line about you is like a name tag, so they introduce you the right way.",
  },
  competitors: {
    title: "Who do buyers compare you with?",
    why: "When someone asks an AI “what's the best one?”, it lists a few brands. Tell us your rivals and we'll check if you're on that list next to them.",
  },
  facts: {
    title: "Check your facts",
    why: "AI apps sometimes say wrong things, like an old price. Once you confirm the true facts, we can catch any AI that gets them wrong.",
  },
  prompts: {
    title: "Pick the questions to track",
    why: "These are questions your customers type into ChatGPT and friends. We'll ask the AI apps the same questions and see if they mention you.",
  },
  crawler: {
    title: "Can AI robots read your site?",
    why: "AI apps send little robots to read websites. This checks the door isn't locked for them, because if they can't read you, they can't recommend you.",
  },
  run: {
    title: "Take your first measurement",
    why: "Now we ask the AI apps your questions and write down what they say. That's your starting score, so later you can watch it go up.",
  },
};

export const STEP_ORDER: SetupStepKey[] = ["profile", "competitors", "facts", "prompts", "crawler", "run"];

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "include", ...init });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.success === false) {
    throw new Error(json?.error ?? json?.message ?? `Something went wrong (${res.status})`);
  }
  return json as T;
}

const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

/* ---------- profile ---------- */

export type Profile = {
  canonicalName: string;
  oneLiner: string;
  category: string;
  targetAudiences: string[];
};

/**
 * What we already know about the company: the saved profile, with the name given at
 * signup as a fallback, so setup never asks again for something the owner entered.
 */
export async function getProfile(): Promise<Profile> {
  const [entity, ctx] = await Promise.all([
    call<{ brandEntity: Partial<Profile> | null }>("/api/geo/brand-entity").catch(() => ({ brandEntity: null })),
    call<{ company: { name?: string } | null }>("/api/app-context").catch(() => ({ company: null })),
  ]);
  const be = entity.brandEntity ?? {};
  return {
    canonicalName: be.canonicalName || ctx.company?.name || "",
    oneLiner: be.oneLiner ?? "",
    category: be.category ?? "",
    targetAudiences: be.targetAudiences ?? [],
  };
}

export type ProfileField = keyof Profile;

export const PROFILE_LABEL: Record<ProfileField, string> = {
  canonicalName: "Brand name",
  oneLiner: "What you do",
  category: "Category",
  targetAudiences: "Who buys from you",
};

export function isFilled(p: Profile, f: ProfileField): boolean {
  const v = p[f];
  return Array.isArray(v) ? v.length > 0 : Boolean(v.trim());
}

export function profileValue(p: Profile, f: ProfileField): string {
  const v = p[f];
  return Array.isArray(v) ? v.join(", ") : v;
}

/** Reads the company website through the enrichment service (can take a minute). */
export async function readWebsiteIntoProfile(): Promise<void> {
  await call("/api/geo/auto-seed", jsonInit("POST", {}));
}

export async function saveProfile(p: Profile): Promise<void> {
  await call("/api/geo/brand-entity", jsonInit("PATCH", p));
}

/* ---------- competitors ---------- */

/** Pull website-looking things out of free text: "acme.com, https://foo.io and bar.co". */
export function extractDomains(text: string): string[] {
  const found = text.match(/(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s,]*)?/gi) ?? [];
  return [...new Set(found.map((d) => d.trim().replace(/[.,;]+$/, "")))].slice(0, 10);
}

export async function addCompetitor(domain: string): Promise<void> {
  await call("/api/company/rivals", jsonInit("POST", { domain }));
}

/* ---------- facts ---------- */

export type Fact = {
  id: string;
  key: string;
  label: string;
  value: string;
  confirmed: boolean;
  validTo: string | null;
  sourceQuote?: string | null;
  sourceUrl?: string | null;
};

/** Ask the engine to read the website (and profile) for facts. Slow: up to a few minutes. */
export async function suggestFacts(): Promise<{ created: number; siteError: string | null }> {
  return call("/api/visibility/facts/seed", jsonInit("POST"));
}

export async function listFactsToReview(): Promise<Fact[]> {
  const d = await call<{ facts: Fact[] }>("/api/visibility/facts");
  return d.facts.filter((f) => !f.confirmed && !f.validTo);
}

export async function confirmFact(id: string, value?: string): Promise<void> {
  await call(`/api/visibility/facts/${id}`, jsonInit("PATCH", value ? { value, confirmed: true } : { confirmed: true }));
}

export async function addFact(label: string, value: string): Promise<void> {
  await call("/api/visibility/facts", jsonInit("POST", { key: label, label, value, confirmed: true }));
}

/* ---------- prompts ---------- */

/** Most questions setup lets an owner pick (the checklist counts this step done at 5). */
export const MAX_SETUP_PROMPTS = 5;

export type SuggestedPrompt = { query: string; set: string; reason: string; footer: boolean };

export async function suggestPrompts(): Promise<SuggestedPrompt[]> {
  const d = await call<{ prompts: SuggestedPrompt[] }>("/api/visibility/prompts/suggest", jsonInit("POST"));
  return d.prompts ?? [];
}

export async function addPrompt(p: { query: string; set?: string; reason?: string; footer?: boolean; suggested: boolean }): Promise<void> {
  await call(
    "/api/visibility/prompts",
    jsonInit("POST", {
      query: p.query,
      set: p.set,
      reason: p.reason,
      isFooter: Boolean(p.footer),
      source: p.suggested ? "SUGGESTED" : "MANUAL",
    })
  );
}

/* ---------- crawler + first run ---------- */

export async function startCrawlerCheck(): Promise<void> {
  await call("/api/visibility/crawler", jsonInit("POST", {}));
}

export async function startFirstRun(): Promise<{ plannedCalls?: number; alreadyRunning?: boolean }> {
  return call("/api/visibility/run", jsonInit("POST", {}));
}
