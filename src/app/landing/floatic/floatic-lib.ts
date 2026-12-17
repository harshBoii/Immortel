// Helpers for the Floatic landing page (/landing/floatic): consent storage,
// opt-in analytics, pricing, the AI presence check types and supported platforms.

export type ConsentCategory = "analytics";
export type ConsentChoice = "granted" | "denied";

const STORAGE_KEY = "floatic-consent";
const LEGACY_STORAGE_KEY = "floatic-consent";
const CHANGE_EVENT = "floatic-consent-change";

function readAll(): Partial<Record<ConsentCategory, ConsentChoice>> {
  if (typeof window === "undefined") return {};
  try {
    // A choice saved under the pre-rename key still counts, so returning visitors aren't asked again.
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function readChoice(category: ConsentCategory): ConsentChoice | null {
  return readAll()[category] ?? null;
}

export async function needsAnswer(categories: ConsentCategory[]): Promise<boolean> {
  const stored = readAll();
  return categories.some((c) => !stored[c]);
}

export function saveChoices(choices: Partial<Record<ConsentCategory, ConsentChoice>>) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readAll(), ...choices }));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function onConsentChange(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}

/** Action analytics only fire after the visitor opts in. */
export async function trackEvent(name: string, props: Record<string, string> = {}) {
  if (readChoice("analytics") !== "granted") return;
  if (process.env.NODE_ENV !== "production") console.debug("[floatic] event", name, props);
}

/** Our own Ask AI widget (the one customers embed) runs in this page's footer with Floatic's site key. */
export const floaticSiteKey = process.env.NEXT_PUBLIC_FLOATIC_SITE_KEY ?? process.env.NEXT_PUBLIC_FLOTIC_SITE_KEY ?? ""; // second name: pre-rename env var

/** Shared with the onboarding plan step so both always show the same plans. */
export { widgetPricing, SIGNUP_TIERS, formatInr } from "@/lib/subscription/signup-tiers";

export type AeoEngineResult = { engine: string; label: string; answered: boolean; recognized: boolean; ownSiteCited: boolean };

/** Response of POST /api/public/aeo-check (computed by the engine service). */
export type AeoResult = {
  productName: string;
  website: string;
  domain: string;
  score: number;
  strength: "strong" | "developing";
  placement: "hero" | "footer";
  summary: string;
  signals: string[];
  engines: AeoEngineResult[];
  cached: boolean;
  checkedAt: number;
  remaining: number;
};

export const floaticPlatforms = [
  { name: "WordPress", note: "Plugin or one snippet in your theme." },
  { name: "Shopify", note: "Theme app block, no code required." },
  { name: "Webflow", note: "Paste once in site-wide custom code." },
  { name: "Framer", note: "Drop in through the site's custom code settings." },
  { name: "Any website", note: "One script tag, wherever you place it." },
];
