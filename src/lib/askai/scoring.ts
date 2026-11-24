/**
 * Lead scoring for Ask AI chats. The analysis model extracts features; the score, stage and the
 * reasons shown to the owner are computed here, deterministically.
 */
import { MAX_UNPROMPTED_OFFERS, SKIP_COOLDOWN_TURNS } from "./forms";

export type IntentFlags = { pricing?: boolean; demo?: boolean; comparison?: boolean; timeline?: "now" | "soon" | "later" | null; switching?: boolean };
export type ScoreInput = {
  fit: number; // 0..1
  intent: IntentFlags;
  visitorTurns: number;
  returnVisit?: boolean;
  contactGiven: boolean;
  requiredFieldsComplete: boolean;
  signals?: Array<{ key: string; value: string }>;
};
export type Stage = "NEW" | "WARM" | "HOT" | "QUALIFIED";

export const STAGE_THRESHOLDS = { WARM: 40, HOT: 70 };

export function scoreLead(i: ScoreInput): { score: number; stage: Stage; reasons: string[] } {
  const reasons: string[] = [];
  const fit = Math.max(0, Math.min(1, i.fit ?? 0.5));
  let score = Math.round(30 * fit);
  if (fit >= 0.7) reasons.push("matches your ideal customer");
  let intent = 0;
  if (i.intent.pricing) { intent += 12; reasons.push("asked about pricing"); }
  if (i.intent.demo) { intent += 15; reasons.push("asked for a demo"); }
  if (i.intent.comparison) { intent += 6; reasons.push("comparing options"); }
  if (i.intent.timeline === "now") { intent += 15; reasons.push('timeline "now"'); }
  else if (i.intent.timeline === "soon") { intent += 8; reasons.push("timeline in the next few months"); }
  if (i.intent.switching) { intent += 7; reasons.push("switching from another tool"); }
  score += Math.min(40, intent);
  const eng = Math.min(5, i.visitorTurns) * 2 + (i.returnVisit ? 2 : 0);
  score += Math.min(10, eng);
  if (i.visitorTurns >= 3) reasons.push(`${i.visitorTurns} follow-up questions`);
  if (i.contactGiven) { score += 20; reasons.push("shared contact details"); }
  for (const s of (i.signals ?? []).slice(0, 3)) {
    if (["size", "timeline", "current_tool", "budget"].includes(s.key)) reasons.push(`${s.key.replace("_", " ")}: ${s.value}`);
  }
  score = Math.max(0, Math.min(100, score));
  let stage: Stage = "NEW";
  if (score >= STAGE_THRESHOLDS.WARM) stage = "WARM";
  if (score >= STAGE_THRESHOLDS.HOT) stage = "HOT";
  if (stage === "HOT" && i.contactGiven && i.requiredFieldsComplete) stage = "QUALIFIED";
  return { score, stage, reasons: [...new Set(reasons)] };
}

/** Should the brand layer offer a form now? Never pushy: capped, with a cooldown after a skip. */
export function shouldOfferForm(s: { offersShown: number; visitorTurns: number; lastSkipAtTurn: number | null; contactGiven: boolean; optedOut: boolean }): boolean {
  if (s.contactGiven || s.optedOut) return false;
  if (s.offersShown >= MAX_UNPROMPTED_OFFERS) return false;
  if (s.lastSkipAtTurn != null && s.visitorTurns - s.lastSkipAtTurn < SKIP_COOLDOWN_TURNS) return false;
  return true;
}

export function toLeadStage(stage: Stage): "NEW" | "WARM" | "HOT" | "QUALIFIED" {
  return stage;
}
