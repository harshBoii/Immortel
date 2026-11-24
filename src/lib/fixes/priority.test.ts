import { describe, expect, it } from "vitest";
import { canTransition, evidenceConfidence, fixPriority, liteVerification } from "./priority";

describe("fixPriority", () => {
  it("rewards impact and confidence, penalises effort", () => {
    expect(fixPriority(1, 1, "S")).toBe(100);
    expect(fixPriority(1, 1, "L")).toBeCloseTo(33.3, 1);
    expect(fixPriority(0.5, 0.8, "M")).toBe(20);
    expect(fixPriority(2, -1, "S")).toBe(0);
  });
});

describe("evidenceConfidence", () => {
  it("grows with sample size and engine agreement", () => {
    expect(evidenceConfidence(30, 3, 3)).toBe(1);
    expect(evidenceConfidence(3, 1, 3)).toBeLessThan(evidenceConfidence(30, 3, 3));
    expect(evidenceConfidence(0, 0, 3)).toBe(0.2);
  });
});

describe("workflow", () => {
  it("never publishes without approval", () => {
    expect(canTransition("DRAFT", "PUBLISHED")).toBe(false);
    expect(canTransition("IN_REVIEW", "PUBLISHED")).toBe(false);
    expect(canTransition("APPROVED", "PUBLISHED")).toBe(true);
  });
  it("allows rollback from published back to approved", () => {
    expect(canTransition("PUBLISHED", "APPROVED")).toBe(true);
  });
});

describe("liteVerification", () => {
  const before = { rate: 0.18, low: 0.13, high: 0.25, n: 120 };
  it("verified only when outside the range with enough data", () => {
    expect(liteVerification(before, { rate: 0.4, low: 0.32, high: 0.48, n: 120 })).toBe("VERIFIED");
    expect(liteVerification(before, { rate: 0.22, low: 0.16, high: 0.29, n: 120 })).toBe("INCONCLUSIVE");
    expect(liteVerification(before, { rate: 0.4, low: 0.32, high: 0.48, n: 12 })).toBe("INCONCLUSIVE");
    expect(liteVerification(before, { rate: 0.05, low: 0.02, high: 0.1, n: 120 })).toBe("NOT_VERIFIED");
  });
});
