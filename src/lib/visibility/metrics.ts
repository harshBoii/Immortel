/**
 * AI Visibility metric definitions (formula v1). Pure functions — the dashboard, PDF, CSV,
 * alerts and the widget all use these, so recalculating from stored answers is deterministic.
 *
 * Scope = engine × prompt set × window. Only SCHEDULED answers are passed in.
 */

export const FORMULA_VERSION = 1;
export const WINDOW_DAYS = 28;
export const Z_90 = 1.645;
export const MIN_N = 30; // show a rate
export const THIN_N = 10; // show greyed "thin data" with range between THIN_N and MIN_N
export const MIN_RANKED_FOR_POSITION = 10;

export type Engine = "CHATGPT" | "PERPLEXITY" | "GEMINI" | "CLAUDE";

export type AnswerForMetrics = {
  id: string;
  promptId: string;
  engine: Engine;
  sampleIndex: number | null;
  runBatchId: string | null;
  promptSetId?: string | null;
  ownCited: boolean;
  /** subject name → rank (null when named but not in a list) */
  mentions: Record<string, number | null>;
};

export type Subject = { name: string; isSelf: boolean };

export type Interval = { low: number; high: number };

/** Wilson score interval for a proportion x/n (default 90%). Returns null when n = 0. */
export function wilson(x: number, n: number, z = Z_90): Interval | null {
  if (n <= 0) return null;
  const p = x / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

export type DataLevel = "none" | "insufficient" | "thin" | "ok";

export function dataLevel(n: number): DataLevel {
  if (n <= 0) return "none";
  if (n < THIN_N) return "insufficient";
  if (n < MIN_N) return "thin";
  return "ok";
}

export type SubjectMetric = {
  subjectName: string;
  isSelf: boolean;
  engine: Engine | null;
  n: number;
  mentions: number;
  mentionRate: number | null;
  range: Interval | null;
  sov: number | null;
  ownCitations: number;
  ownCitationRate: number | null;
  ownCitationRange: Interval | null;
  avgPosition: number | null;
  rankedMentions: number;
  consistency: number | null;
  consistencyBand: Interval | null;
  level: DataLevel;
};

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * Consistency: for each prompt × engine × batch cell with ≥ 2 samples, the share of samples that
 * agree with the majority on "named / not named". Mean + 25th–75th percentile band.
 */
export function consistencyFor(answers: AnswerForMetrics[], subjectName: string) {
  const cells = new Map<string, boolean[]>();
  for (const a of answers) {
    const key = `${a.promptId}|${a.engine}|${a.runBatchId ?? "-"}`;
    const arr = cells.get(key) ?? [];
    arr.push(subjectName in a.mentions);
    cells.set(key, arr);
  }
  const scores: number[] = [];
  for (const arr of cells.values()) {
    if (arr.length < 2) continue;
    const yes = arr.filter(Boolean).length;
    scores.push(Math.max(yes, arr.length - yes) / arr.length);
  }
  if (!scores.length) return { mean: null, band: null };
  scores.sort((x, y) => x - y);
  const mean = scores.reduce((s, v) => s + v, 0) / scores.length;
  return { mean, band: { low: quantile(scores, 0.25), high: quantile(scores, 0.75) } };
}

/** Metrics for every subject (brand + fixed competitor list) for one scope of answers. */
export function computeScopeMetrics(
  answers: AnswerForMetrics[],
  subjects: Subject[],
  engine: Engine | null
): SubjectMetric[] {
  const n = answers.length;
  const mentionedCounts = new Map<string, number>();
  for (const s of subjects) {
    mentionedCounts.set(s.name, answers.filter((a) => s.name in a.mentions).length);
  }
  const totalMentioned = [...mentionedCounts.values()].reduce((s, v) => s + v, 0);
  const ownCitations = answers.filter((a) => a.ownCited).length;

  return subjects.map((s) => {
    const mentions = mentionedCounts.get(s.name) ?? 0;
    const ranks = answers
      .map((a) => a.mentions[s.name])
      .filter((r): r is number => typeof r === "number");
    const cons = consistencyFor(answers, s.name);
    return {
      subjectName: s.name,
      isSelf: s.isSelf,
      engine,
      n,
      mentions,
      mentionRate: n ? mentions / n : null,
      range: wilson(mentions, n),
      sov: totalMentioned ? mentions / totalMentioned : null,
      ownCitations: s.isSelf ? ownCitations : 0,
      ownCitationRate: s.isSelf && n ? ownCitations / n : null,
      ownCitationRange: s.isSelf ? wilson(ownCitations, n) : null,
      avgPosition:
        ranks.length >= MIN_RANKED_FOR_POSITION ? ranks.reduce((x, y) => x + y, 0) / ranks.length : null,
      rankedMentions: ranks.length,
      consistency: cons.mean,
      consistencyBand: cons.band,
      level: dataLevel(n),
    };
  });
}

/** All engines combined (engine = null) plus one scope per engine present in the answers. */
export function computeAllMetrics(answers: AnswerForMetrics[], subjects: Subject[]): SubjectMetric[] {
  const out = computeScopeMetrics(answers, subjects, null);
  const engines = [...new Set(answers.map((a) => a.engine))].sort();
  for (const e of engines) {
    out.push(...computeScopeMetrics(answers.filter((a) => a.engine === e), subjects, e));
  }
  return out;
}

export function pct(v: number | null | undefined, digits = 0): string {
  if (v == null || Number.isNaN(v)) return "—";
  return `${(v * 100).toFixed(digits)}%`;
}

export function rangeText(r: Interval | null | undefined): string {
  if (!r) return "";
  return `${Math.round(r.low * 100)}–${Math.round(r.high * 100)}%`;
}

export const ENGINE_LABEL: Record<Engine, string> = {
  CHATGPT: "ChatGPT",
  PERPLEXITY: "Perplexity",
  GEMINI: "Gemini",
  CLAUDE: "Claude",
};
