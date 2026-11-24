/** Fix priority = impact × confidence ÷ effort (0–100). Inputs are shown on every row. */
export type Effort = "S" | "M" | "L";
const EFFORT_WEIGHT: Record<Effort, number> = { S: 1, M: 2, L: 3 };

export function fixPriority(impact: number, confidence: number, effort: Effort): number {
  const i = Math.max(0, Math.min(1, impact));
  const c = Math.max(0, Math.min(1, confidence));
  return Math.round(((i * c) / EFFORT_WEIGHT[effort]) * 1000) / 10;
}

/** Evidence confidence from sample size and how many engines agree (0.2–1). */
export function evidenceConfidence(n: number, enginesAgreeing: number, enginesTotal: number): number {
  const sample = Math.min(1, n / 30);
  const agree = enginesTotal > 0 ? enginesAgreeing / enginesTotal : 0.5;
  return Math.round(Math.max(0.2, 0.5 * sample + 0.5 * agree) * 100) / 100;
}

export const FIX_STATUSES = [
  "DRAFT", "IN_REVIEW", "APPROVED", "PUBLISHED", "MEASURING", "VERIFIED", "INCONCLUSIVE", "NOT_VERIFIED", "DISMISSED",
] as const;
export type FixStatus = (typeof FIX_STATUSES)[number];

const ALLOWED: Record<FixStatus, FixStatus[]> = {
  DRAFT: ["IN_REVIEW", "APPROVED", "DISMISSED"],
  IN_REVIEW: ["DRAFT", "APPROVED", "DISMISSED"],
  APPROVED: ["IN_REVIEW", "PUBLISHED", "DISMISSED"],
  PUBLISHED: ["MEASURING", "APPROVED"], // APPROVED = rolled back
  MEASURING: ["VERIFIED", "INCONCLUSIVE", "NOT_VERIFIED", "APPROVED"],
  VERIFIED: ["APPROVED"],
  INCONCLUSIVE: ["MEASURING", "APPROVED"],
  NOT_VERIFIED: ["MEASURING", "APPROVED"],
  DISMISSED: ["DRAFT"],
};

/** Approve and publish are separate steps; nothing publishes without an approval record. */
export function canTransition(from: FixStatus, to: FixStatus): boolean {
  return ALLOWED[from]?.includes(to) ?? false;
}

/** Lite verification after publishing: did the linked prompts move outside the before-range? */
export function liteVerification(
  before: { rate: number; low: number; high: number; n: number },
  after: { rate: number; low: number; high: number; n: number },
  minN = 30
): "VERIFIED" | "NOT_VERIFIED" | "INCONCLUSIVE" {
  if (before.n < minN || after.n < minN) return "INCONCLUSIVE";
  if (after.low > before.high) return "VERIFIED";
  if (after.high < before.low) return "NOT_VERIFIED";
  return "INCONCLUSIVE";
}
