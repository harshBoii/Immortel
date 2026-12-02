// Helpers for the Flotic landing page (/landing/floatic): consent storage,
// opt-in analytics, footer engine links and supported platforms.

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

export const floticQuestion = "What is Flotic, and how does an AI footer help a website's visitors?";

export type FooterEngine = { name: string; url: string };

export const footerEngines: FooterEngine[] = [
  { name: "ChatGPT", url: "https://chatgpt.com/?q=" },
  { name: "Claude", url: "https://claude.ai/new?q=" },
  { name: "Perplexity", url: "https://www.perplexity.ai/search?q=" },
];

export function footerQuestionUrl(engine: FooterEngine): string {
  return engine.url + encodeURIComponent(floticQuestion);
}

export const floticPlatforms = [
  { name: "WordPress", note: "Plugin or snippet in your theme footer." },
  { name: "Shopify", note: "Theme app block, no code required." },
  { name: "Webflow", note: "Paste once in site-wide custom code." },
  { name: "Framer", note: "Drop in through the site's custom code settings." },
  { name: "Any website", note: "One script tag, wherever your footer lives." },
];
