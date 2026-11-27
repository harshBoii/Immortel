import { describe, expect, it } from "vitest";
import { skeletonForPath } from "./routeSkeleton";

describe("skeletonForPath", () => {
  it("matches page shapes", () => {
    expect(skeletonForPath("/")).toEqual({ variant: "overview" });
    expect(skeletonForPath("/visibility")).toEqual({ variant: "overview" });
    expect(skeletonForPath("/visibility/fixes")).toEqual({ variant: "split" });
    expect(skeletonForPath("/visibility/answers")).toEqual({ variant: "table" });
    expect(skeletonForPath("/visibility/facts")).toEqual({ variant: "form" });
    expect(skeletonForPath("/ask-ai/conversations")).toEqual({ variant: "table" });
    expect(skeletonForPath("/ask-ai/conversations/abc123")).toEqual({ variant: "detail" });
    expect(skeletonForPath("/calls/leads")).toEqual({ variant: "table", container: "wide" });
    expect(skeletonForPath("/connection")).toEqual({ variant: "cards" });
    expect(skeletonForPath("/help")).toEqual({ variant: "doc", container: "narrow" });
  });
  it("ignores trailing slashes and falls back to a table", () => {
    expect(skeletonForPath("/visibility/")).toEqual({ variant: "overview" });
    expect(skeletonForPath("/something-new")).toEqual({ variant: "table" });
  });
});
