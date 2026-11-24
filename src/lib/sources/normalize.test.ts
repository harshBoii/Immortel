import { describe, expect, it } from "vitest";
import { normalizeUrl } from "./normalize";
import { pitchScore, registrable } from "./score";

describe("normalizeUrl (matches the Python engine service)", () => {
  it.each([
    ["https://www.G2.com/products/acme/?utm_source=x&utm_medium=y#reviews", "https://g2.com/products/acme"],
    ["http://example.com:80/a/?b=2&a=1&fbclid=zz", "http://example.com/a?a=1&b=2"],
    ["example.com", "https://example.com/"],
    ["https://reddit.com/r/smallbusiness/comments/abc/?ref=share", "https://reddit.com/r/smallbusiness/comments/abc"],
    ["https://www.capterra.com/p/180579/Vyapar/?utm_source=openai", "https://capterra.com/p/180579/Vyapar"],
  ])("%s", (a, b) => expect(normalizeUrl(a)).toBe(b));
});

describe("pitch list helpers", () => {
  it("ranks by citations × engines × value", () => {
    expect(pitchScore(10, 3, 2)).toBeGreaterThan(pitchScore(10, 1, 2));
    expect(pitchScore(5, 0, 0)).toBe(5);
  });
  it("registrable domain", () => {
    expect(registrable("blog.acme.co.in")).toBe("acme.co.in");
    expect(registrable("www.economictimes.indiatimes.com")).toBe("indiatimes.com");
  });
});
