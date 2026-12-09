import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const { requestOrigin } = await import("./site");

const req = (headers: Record<string, string>, url = "https://immortel.vercel.app/api/public/ask-ai/config?key=pk_x") =>
  new Request(url, { headers });

describe("requestOrigin", () => {
  it("uses Origin when the browser sends it (widget on a customer's site)", () => {
    expect(requestOrigin(req({ origin: "https://shop.example.com", referer: "https://other.example/" }))).toBe("https://shop.example.com");
  });
  it("falls back to Referer on same-origin GETs, which carry no Origin", () => {
    expect(requestOrigin(req({ referer: "https://immortel.vercel.app/landing/floatic?from=%2F" }))).toBe("https://immortel.vercel.app");
  });
  it("falls back to the request's own origin when the browser marks it same-origin", () => {
    expect(requestOrigin(req({ "sec-fetch-site": "same-origin" }))).toBe("https://immortel.vercel.app");
  });
  it("returns null with no origin signal at all", () => {
    expect(requestOrigin(req({}))).toBeNull();
    expect(requestOrigin(req({ "sec-fetch-site": "cross-site" }))).toBeNull();
  });
  it("ignores an opaque 'null' Origin", () => {
    expect(requestOrigin(req({ origin: "null" }))).toBeNull();
  });
});
