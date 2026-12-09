// Helpers for the Flotic landing page (/landing/floatic): consent storage,
// opt-in analytics, pricing, the AI presence check types and supported platforms.

export type ConsentCategory = "analytics";
export type ConsentChoice = "granted" | "denied";

const STORAGE_KEY = "flotic-consent";
const CHANGE_EVENT = "flotic-consent-change";

function readAll(): Partial<Record<ConsentCategory, ConsentChoice>> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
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
  if (process.env.NODE_ENV !== "production") console.debug("[flotic] event", name, props);
}

/** Our own Ask AI widget (the one customers embed) runs in this page's footer with Flotic's site key. */
export const floticSiteKey = process.env.NEXT_PUBLIC_FLOTIC_SITE_KEY ?? "";

export const widgetPricing = {
  widgetPriceCents: 0,
  freeAiEnquiries: 50,
  trackedQueryPriceCents: 10,
  currency: "USD",
};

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

export const floticPlatforms = [
  { name: "WordPress", note: "Plugin or one snippet in your theme." },
  { name: "Shopify", note: "Theme app block, no code required." },
  { name: "Webflow", note: "Paste once in site-wide custom code." },
  { name: "Framer", note: "Drop in through the site's custom code settings." },
  { name: "Any website", note: "One script tag, wherever you place it." },
];
