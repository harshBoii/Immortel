/** @jsxImportSource preact */
/** Widget renderer for engine answers (untrusted markdown) — elements only, no HTML injection. */
import { parseMarkdown, safeHref, type Inline } from "../../lib/markdown/mini";

function inline(nodes: Inline[]): preact.ComponentChildren {
  return nodes.map((n, i) => {
    switch (n.t) {
      case "text": return n.v;
      case "b": return <strong key={i}>{inline(n.c)}</strong>;
      case "i": return <em key={i}>{inline(n.c)}</em>;
      case "code": return <code key={i}>{n.v}</code>;
      case "a": {
        const href = safeHref(n.href);
        return href ? <a key={i} href={href} target="_blank" rel="noopener noreferrer nofollow">{inline(n.c)}</a> : <span key={i}>{inline(n.c)}</span>;
      }
    }
  });
}

export function Md({ text }: { text: string }) {
  return (
    <div class="md">
      {parseMarkdown(text).map((b, i) => {
        if (b.t === "p") return <p key={i}>{b.lines.map((l, j) => <span key={j}>{j ? <br /> : null}{inline(l)}</span>)}</p>;
        if (b.t === "h") return <p key={i} class="md-h">{inline(b.c)}</p>;
        if (b.t === "ul") return <ul key={i}>{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ul>;
        if (b.t === "ol") return <ol key={i} start={b.start}>{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ol>;
        return <hr key={i} />;
      })}
    </div>
  );
}

/** Truncate long markdown by blocks (keeps formatting intact). */
export function truncateMd(text: string, max: number): { text: string; cut: boolean } {
  if (text.length <= max) return { text, cut: false };
  const parts = text.split(/\n{2,}/);
  let out = "";
  for (const p of parts) {
    if ((out + "\n\n" + p).length > max && out) break;
    out = out ? `${out}\n\n${p}` : p;
  }
  if (out.length > max * 1.3) out = out.slice(0, max).replace(/\s+\S*$/, "") + "…";
  return { text: out, cut: true };
}
