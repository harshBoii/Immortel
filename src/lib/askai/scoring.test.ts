import { describe, expect, it } from "vitest";
import { scoreLead, shouldOfferForm } from "./scoring";
import { defaultForms, maskContact, splitPii, validateFormDefs, validateStep, contactStep } from "./forms";

describe("scoreLead", () => {
  it("a curious anonymous visitor is NEW", () => {
    const r = scoreLead({ fit: 0.5, intent: {}, visitorTurns: 1, contactGiven: false, requiredFieldsComplete: false });
    expect(r.stage).toBe("NEW");
    expect(r.score).toBeLessThan(40);
  });
  it("pricing + timeline now + contact + fit → QUALIFIED with reasons", () => {
    const r = scoreLead({
      fit: 0.8, intent: { pricing: true, timeline: "now", switching: true }, visitorTurns: 3, contactGiven: true,
      requiredFieldsComplete: true, signals: [{ key: "current_tool", value: "Vyapar" }],
    });
    expect(r.score).toBeGreaterThanOrEqual(70);
    expect(r.stage).toBe("QUALIFIED");
    expect(r.reasons).toContain("asked about pricing");
    expect(r.reasons).toContain("shared contact details");
    expect(r.reasons).toContain("current tool: Vyapar");
  });
  it("HOT without contact is not QUALIFIED", () => {
    const r = scoreLead({ fit: 1, intent: { pricing: true, demo: true, timeline: "now" }, visitorTurns: 5, contactGiven: false, requiredFieldsComplete: true });
    expect(r.stage).toBe("HOT");
  });
  it("is capped at 100", () => {
    const r = scoreLead({ fit: 1, intent: { pricing: true, demo: true, comparison: true, timeline: "now", switching: true }, visitorTurns: 20, returnVisit: true, contactGiven: true, requiredFieldsComplete: true });
    expect(r.score).toBe(100);
  });
});

describe("form offers are never pushy", () => {
  const base = { offersShown: 0, visitorTurns: 1, lastSkipAtTurn: null, contactGiven: false, optedOut: false };
  it("offers at most twice", () => {
    expect(shouldOfferForm(base)).toBe(true);
    expect(shouldOfferForm({ ...base, offersShown: 2 })).toBe(false);
  });
  it("waits 2 visitor turns after a skip", () => {
    expect(shouldOfferForm({ ...base, offersShown: 1, visitorTurns: 3, lastSkipAtTurn: 2 })).toBe(false);
    expect(shouldOfferForm({ ...base, offersShown: 1, visitorTurns: 4, lastSkipAtTurn: 2 })).toBe(true);
  });
  it("never offers after contact or opt-out", () => {
    expect(shouldOfferForm({ ...base, contactGiven: true })).toBe(false);
    expect(shouldOfferForm({ ...base, optedOut: true })).toBe(false);
  });
});

describe("forms", () => {
  it("default forms respect the step/field limits", () => {
    expect(validateFormDefs(defaultForms("Acme"))).toBeNull();
  });
  it("rejects a step with too many fields", () => {
    const bad = [{ id: "x", label: "x", receipt: "", thankYou: "", steps: [{ fields: [1, 2, 3, 4].map((i) => ({ key: `f${i}`, label: "f", type: "text" as const })) }] }];
    expect(validateFormDefs(bad)).toMatch(/more than 3 fields/);
  });
  it("contact step needs a phone or an email and validates them", () => {
    const step = contactStep("Acme");
    expect(validateStep(step, { name: "R" })).toHaveProperty("phone");
    expect(validateStep(step, { email: "nope" })).toHaveProperty("email");
    expect(validateStep(step, { phone: "12" })).toHaveProperty("phone");
    expect(validateStep(step, { phone: "+91 98765 43210" })).toEqual({});
  });
  it("chips must be one of the options", () => {
    const step = defaultForms("Acme")[0].steps[0];
    expect(validateStep(step, { size: "2–10", timeline: "This month" })).toEqual({});
    expect(validateStep(step, { size: "lots", timeline: "This month" })).toHaveProperty("size");
  });
  it("splits contact data from qualification answers and masks receipts", () => {
    const step = contactStep("Acme");
    const { pii, qual } = splitPii(step, { name: "Ravi", phone: "+91 98765 43210", extra: "x" });
    expect(pii).toEqual({ name: "Ravi", phone: "+91 98765 43210" });
    expect(qual).toEqual({});
    expect(maskContact({ phone: "+91 98765 43210", email: "ravi@kirana.in" })).toBe("+91 98•••• · ra•••@kirana.in");
  });
});
