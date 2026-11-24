/** Pure decision rule for fix verification (see verify.ts). */
import { MIN_N, wilson } from "@/lib/visibility/metrics";

export type RateWindow = { named: number; n: number };
export type VerificationResult = {
  status: "MEASURING" | "VERIFIED" | "NOT_VERIFIED" | "INCONCLUSIVE";
  reason: string;
  before: RateWindow; after: RateWindow; controlBefore: RateWindow; controlAfter: RateWindow;
};

const rate = (w: RateWindow) => (w.n ? w.named / w.n : 0);

/** Pure decision rule (unit-tested). */
export function classifyVerification(before: RateWindow, after: RateWindow, controlBefore: RateWindow, controlAfter: RateWindow, opts: { minN?: number; maxWaitReached?: boolean } = {}): Omit<VerificationResult, "before" | "after" | "controlBefore" | "controlAfter"> {
  const minN = opts.minN ?? MIN_N;
  if (before.n < minN || after.n < minN) {
    return opts.maxWaitReached
      ? { status: "INCONCLUSIVE", reason: `Not enough answers to decide (before n=${before.n}, after n=${after.n}, need ${minN}).` }
      : { status: "MEASURING", reason: `Collecting answers (after n=${after.n} of ${minN}).` };
  }
  const b = wilson(before.named, before.n)!;
  const a = wilson(after.named, after.n)!;
  const treatedDelta = rate(after) - rate(before);
  const controlDelta = controlBefore.n >= minN && controlAfter.n >= minN ? rate(controlAfter) - rate(controlBefore) : 0;
  if (a.low > b.high && treatedDelta > controlDelta) {
    return { status: "VERIFIED", reason: `Linked prompts moved from ${pct(before)} to ${pct(after)} (outside the range), more than the control set (${signed(controlDelta)}).` };
  }
  if (a.high < b.low) return { status: "NOT_VERIFIED", reason: `Linked prompts fell from ${pct(before)} to ${pct(after)}.` };
  return { status: "INCONCLUSIVE", reason: `Change from ${pct(before)} to ${pct(after)} is within normal variation${controlDelta ? ` (control moved ${signed(controlDelta)})` : ""}.` };
}

const pct = (w: RateWindow) => `${Math.round(rate(w) * 100)}% (n=${w.n})`;
const signed = (d: number) => `${d >= 0 ? "+" : ""}${Math.round(d * 100)} pts`;

