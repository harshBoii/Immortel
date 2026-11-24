import { describe, expect, it } from "vitest";
import { classifyVerification } from "./verifyRule";

const w = (named: number, n: number) => ({ named, n });

describe("fix verification (treated vs control)", () => {
  it("keeps measuring until both windows have enough answers", () => {
    expect(classifyVerification(w(5, 40), w(20, 12), w(10, 60), w(11, 20)).status).toBe("MEASURING");
  });
  it("becomes inconclusive (never verified) when data stays thin past the wait limit", () => {
    expect(classifyVerification(w(5, 40), w(20, 12), w(10, 60), w(11, 20), { maxWaitReached: true }).status).toBe("INCONCLUSIVE");
  });
  it("verified when the treated rate moves outside its range and beats the control set", () => {
    const r = classifyVerification(w(6, 60), w(36, 60), w(30, 90), w(31, 90));
    expect(r.status).toBe("VERIFIED");
  });
  it("not verified when the control set moved just as much", () => {
    const r = classifyVerification(w(6, 60), w(36, 60), w(6, 90), w(60, 90));
    expect(r.status).toBe("INCONCLUSIVE");
  });
  it("within normal variation → inconclusive", () => {
    expect(classifyVerification(w(18, 60), w(22, 60), w(30, 90), w(30, 90)).status).toBe("INCONCLUSIVE");
  });
  it("a clear drop → not verified", () => {
    expect(classifyVerification(w(40, 60), w(8, 60), w(30, 90), w(30, 90)).status).toBe("NOT_VERIFIED");
  });
});
