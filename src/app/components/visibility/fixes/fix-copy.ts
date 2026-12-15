// Plain-language copy for the Fix queue: what each fix type means, what each status means, and how
// evidence is labelled. Keep it short and jargon-free; the owner should get it at a glance.
import { ENGINE_LABEL, type Engine } from "@/lib/visibility/metrics";

export type FixLike = {
  type: string;
  title: string;
  status: string;
  impact: number;
  why: string | null;
  payload?: { query?: string } & Record<string, unknown>;
};

export const TYPE_LABEL: Record<string, string> = {
  MISSING_CONTENT: "Missing answer",
  WRONG_FACT_OWN: "Wrong fact on your site",
  WRONG_FACT_THIRD_PARTY: "Wrong fact elsewhere",
  CRAWLER_ACCESS: "AI can't read your site",
  JS_CONTENT: "AI sees a blank page",
  STRUCTURED_DATA: "Missing page labels",
  EARNED_MEDIA: "Not on sites AI trusts",
  ENTITY: "Key facts file",
};

export const STATUS_LABEL: Record<string, string> = {
  DRAFT: "To do",
  IN_REVIEW: "In review",
  APPROVED: "Approved, not live yet",
  PUBLISHED: "Live",
  MEASURING: "Live · measuring",
  VERIFIED: "It worked",
  INCONCLUSIVE: "Too early to tell",
  NOT_VERIFIED: "No change yet",
  DISMISSED: "Dismissed",
};

export const STATUS_TONE: Record<string, "neutral" | "good" | "warn" | "bad" | "info"> = {
  DRAFT: "neutral", IN_REVIEW: "info", APPROVED: "info", PUBLISHED: "good", MEASURING: "info", VERIFIED: "good",
  INCONCLUSIVE: "warn", NOT_VERIFIED: "warn", DISMISSED: "neutral",
};

export function impactLabel(impact: number): string {
  return impact >= 0.7 ? "High impact" : impact >= 0.4 ? "Medium impact" : "Low impact";
}

export function displayTitle(f: FixLike): string {
  const q = f.payload?.query;
  if (f.type === "MISSING_CONTENT" && q) return `Add an answer to “${q}”`;
  return f.title;
}

/** One or two sentences on what's wrong, in plain words. The detailed `why` follows it. */
export function whatsWrong(f: FixLike): string {
  const q = f.payload?.query;
  switch (f.type) {
    case "MISSING_CONTENT":
      return q
        ? `When people ask AI apps “${q}”, you're mostly left out. Your site doesn't have a clear answer to this question, so the AI quotes other sites instead.`
        : "People ask AI apps a question your site doesn't answer clearly, so they quote other sites instead.";
    case "WRONG_FACT_OWN":
      return "AI apps are repeating something wrong about you, and it comes from a page on your own site.";
    case "WRONG_FACT_THIRD_PARTY":
      return "AI apps are repeating something wrong about you that comes from another website.";
    case "CRAWLER_ACCESS":
      return "Some of your pages block the robots AI apps use to read websites, so they can't learn from them.";
    case "JS_CONTENT":
      return "Some pages only show their text after JavaScript runs. AI robots don't run it, so they see an empty page.";
    case "STRUCTURED_DATA":
      return "Your pages are missing hidden labels (schema) that tell AI apps what's on them.";
    case "EARNED_MEDIA":
      return "Websites that AI apps trust mention your competitors but not you.";
    case "ENTITY":
      return "There's no short file on your site (llms.txt) that tells AI apps your key facts.";
    default:
      return f.title;
  }
}

/** Human labels for evidence rows. */
export function evidenceLabel(kind: string, label: string | null): { heading: string; detail?: string } {
  if (kind === "ANSWER") {
    const [engine, date] = (label ?? "").split("·").map((s) => s.trim());
    const name = ENGINE_LABEL[engine as Engine] ?? (engine ? engine.charAt(0) + engine.slice(1).toLowerCase() : "An AI app");
    return { heading: `What ${name} said`, detail: date ? new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : undefined };
  }
  const map: Record<string, string> = {
    PROMPT: "The question people ask",
    SOURCE: "Source page",
    CRAWLER_PAGE: "Page we checked",
    FACT: "Your fact",
    CHAT_MESSAGE: "Visitor chat",
  };
  return { heading: map[kind] ?? "Evidence", detail: undefined };
}
