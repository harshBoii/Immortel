import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown, stripMarkdown } from "./mini";

describe("mini markdown", () => {
  it("parses bold, italic, code, links and bare URLs", () => {
    expect(parseInline("**Vyapar** is *great* with `GST` ([site](https://vyaparapp.in/a)) https://g2.com/x.")).toEqual([
      { t: "b", c: [{ t: "text", v: "Vyapar" }] },
      { t: "text", v: " is " },
      { t: "i", c: [{ t: "text", v: "great" }] },
      { t: "text", v: " with " },
      { t: "code", v: "GST" },
      { t: "text", v: " (" },
      { t: "a", href: "https://vyaparapp.in/a", c: [{ t: "text", v: "site" }] },
      { t: "text", v: ") " },
      { t: "a", href: "https://g2.com/x", c: [{ t: "text", v: "g2.com/x" }] },
      { t: "text", v: "." },
    ]);
  });

  it("parses headings, bullet and numbered lists, paragraphs", () => {
    const md = "**Top picks**\n\n- **Vyapar** — offline\n- TallyPrime\n\n## How to choose\n1. Try two apps\n2. Test printing\n\nDone.";
    const b = parseMarkdown(md);
    expect(b.map((x) => x.t)).toEqual(["p", "ul", "h", "ol", "p"]);
    expect(b[1].t === "ul" && b[1].items.length).toBe(2);
    expect(b[3].t === "ol" && b[3].start).toBe(1);
  });

  it("never turns javascript: links into links", () => {
    const n = parseInline("[click](javascript:alert(1))");
    expect(n.every((x) => x.t === "text")).toBe(true);
  });

  it("asterisk bullets are lists, not italics; multiplication stays text", () => {
    expect(parseMarkdown("* one\n* two")[0].t).toBe("ul");
    expect(parseInline("2 * 3 * 4")).toEqual([{ t: "text", v: "2 * 3 * 4" }]);
  });

  it("strips markdown for short snippets", () => {
    expect(stripMarkdown("- **Vyapar** is [good](https://x.com)")).toBe("• Vyapar is good");
  });
});
