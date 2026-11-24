import { describe, expect, it, vi } from "vitest";
import { WebflowClient, slugify } from "./client";

describe("WebflowClient", () => {
  it("creates and publishes a CMS item with the bearer token", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fake = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith("/items")) return new Response(JSON.stringify({ id: "item1" }), { status: 202 });
      return new Response(JSON.stringify({ publishedItemIds: ["item1"] }), { status: 202 });
    });
    const wf = new WebflowClient("tok", fake as unknown as typeof fetch);
    const item = await wf.createItem("col1", { name: "Q", slug: "q", "post-body": "<p>A</p>" });
    await wf.publishItems("col1", [item.id]);
    expect(calls[0].url).toBe("https://api.webflow.com/v2/collections/col1/items");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(JSON.parse(String(calls[0].init.body)).fieldData["post-body"]).toBe("<p>A</p>");
    expect(calls[1].url).toBe("https://api.webflow.com/v2/collections/col1/items/publish");
  });
  it("maps auth failures", async () => {
    const wf = new WebflowClient("bad", (async () => new Response("no", { status: 401 })) as unknown as typeof fetch);
    await expect(wf.listSites()).rejects.toThrow("WEBFLOW_UNAUTHORIZED");
  });
  it("slugifies titles", () => {
    expect(slugify("Can I import from Tally?")).toBe("can-i-import-from-tally");
  });
});
