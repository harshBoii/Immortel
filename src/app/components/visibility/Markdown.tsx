import type { ReactNode } from "react";
import { parseMarkdown, safeHref, type Inline } from "@/lib/markdown/mini";

/**
 * Renders engine answers (untrusted markdown) as elements — no HTML injection. Optionally highlights
 * the brand (primary tint) and competitors (amber) inside text. Works in server and client components.
 */
export type Highlight = { name: string; self: boolean };

function highlightText(text: string, names: Highlight[], key: string): ReactNode {
  if (!names.length || !text) return text;
  const esc = names.map((n) => n.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(?<![A-Za-z0-9])(${esc.join("|")})(?![A-Za-z0-9])`, "gi");
  return text.split(re).map((part, i) => {
    const hit = names.find((n) => n.name.toLowerCase() === part.toLowerCase());
    if (!hit) return part;
    return (
      <mark key={`${key}-${i}`} className={hit.self ? "rounded bg-primary/15 px-0.5 text-foreground" : "rounded bg-amber-500/20 px-0.5 text-foreground"}>
        {part}
      </mark>
    );
  });
}

function renderInline(nodes: Inline[], names: Highlight[], key: string): ReactNode[] {
  return nodes.map((n, i) => {
    const k = `${key}.${i}`;
    switch (n.t) {
      case "text": return <span key={k}>{highlightText(n.v, names, k)}</span>;
      case "b": return <strong key={k} className="font-semibold text-foreground">{renderInline(n.c, names, k)}</strong>;
      case "i": return <em key={k}>{renderInline(n.c, names, k)}</em>;
      case "code": return <code key={k} className="rounded bg-foreground/5 px-1 py-0.5 font-mono text-[0.9em]">{n.v}</code>;
      case "a": {
        const href = safeHref(n.href);
        return href ? (
          <a key={k} href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-sky-700 underline-offset-2 hover:underline dark:text-sky-300">
            {renderInline(n.c, names, k)}
          </a>
        ) : <span key={k}>{renderInline(n.c, names, k)}</span>;
      }
    }
  });
}

export function Markdown({ text, highlight = [], className = "", compact = false }: { text: string; highlight?: Highlight[]; className?: string; compact?: boolean }) {
  const blocks = parseMarkdown(text);
  const gap = compact ? "space-y-1.5" : "space-y-2.5";
  return (
    <div className={`text-sm leading-relaxed text-foreground/90 ${gap} ${className}`}>
      {blocks.map((b, i) => {
        const k = `b${i}`;
        if (b.t === "p") return <p key={k}>{b.lines.map((l, j) => <span key={j}>{j ? <br /> : null}{renderInline(l, highlight, `${k}.${j}`)}</span>)}</p>;
        if (b.t === "h") return <p key={k} className="pt-1 font-semibold text-foreground">{renderInline(b.c, highlight, k)}</p>;
        if (b.t === "ul") return <ul key={k} className="list-disc space-y-1 pl-5 marker:text-muted-foreground">{b.items.map((it, j) => <li key={j}>{renderInline(it, highlight, `${k}.${j}`)}</li>)}</ul>;
        if (b.t === "ol") return <ol key={k} start={b.start} className="list-decimal space-y-1 pl-5 marker:text-muted-foreground">{b.items.map((it, j) => <li key={j}>{renderInline(it, highlight, `${k}.${j}`)}</li>)}</ol>;
        return <hr key={k} className="border-[var(--glass-border)]" />;
      })}
    </div>
  );
}
