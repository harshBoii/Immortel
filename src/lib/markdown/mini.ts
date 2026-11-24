/**
 * Minimal, safe markdown parser for engine answers (untrusted text). Produces a tiny AST that the
 * dashboard (React) and the widget (Preact) render as elements — never as HTML strings.
 * Supports: paragraphs + line breaks, # headings, - / * / • bullets, 1. numbered lists, ---,
 * **bold**, __bold__, *italic*, `code`, [text](https://…) and bare https:// links.
 */
export type Inline =
  | { t: "text"; v: string }
  | { t: "b"; c: Inline[] }
  | { t: "i"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "a"; href: string; c: Inline[] };

export type Block =
  | { t: "p"; lines: Inline[][] }
  | { t: "h"; level: number; c: Inline[] }
  | { t: "ul"; items: Inline[][] }
  | { t: "ol"; start: number; items: Inline[][] }
  | { t: "hr" };

const INLINE_RE =
  /(`[^`\n]+`)|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^\n]+?)\*\*|__([^\n]+?)__|(?<![\w*])\*([^\s*][^*\n]*?)\*(?![\w*])|(https?:\/\/[^\s<>()[\]]+[^\s<>()[\].,;:!?'"])/g;

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  INLINE_RE.lastIndex = 0;
  const re = new RegExp(INLINE_RE.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ t: "text", v: src.slice(last, m.index) });
    if (m[1]) out.push({ t: "code", v: m[1].slice(1, -1) });
    else if (m[2] && m[3]) out.push({ t: "a", href: m[3], c: parseInline(m[2]) });
    else if (m[4] != null) out.push({ t: "b", c: parseInline(m[4]) });
    else if (m[5] != null) out.push({ t: "b", c: parseInline(m[5]) });
    else if (m[6] != null) out.push({ t: "i", c: parseInline(m[6]) });
    else if (m[7]) out.push({ t: "a", href: m[7], c: [{ t: "text", v: m[7].replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") }] });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ t: "text", v: src.slice(last) });
  return out;
}

const UL_RE = /^\s{0,6}[-*•]\s+(.*)$/;
const OL_RE = /^\s{0,6}(\d{1,3})[.)]\s+(.*)$/;
const H_RE = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR_RE = /^\s*([-*_])(\s*\1){2,}\s*$/;

export function parseMarkdown(text: string): Block[] {
  const blocks: Block[] = [];
  const lines = (text ?? "").replace(/\r\n?/g, "\n").split("\n");
  let para: Inline[][] = [];
  let list: { t: "ul" | "ol"; start: number; items: Inline[][] } | null = null;
  const flushPara = () => { if (para.length) { blocks.push({ t: "p", lines: para }); para = []; } };
  const flushList = () => { if (list) { blocks.push(list.t === "ul" ? { t: "ul", items: list.items } : { t: "ol", start: list.start, items: list.items }); list = null; } };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if (HR_RE.test(line) && !UL_RE.test(line.replace(/^\s*([-*])\s+(?=\S)/, ""))) { flushPara(); flushList(); blocks.push({ t: "hr" }); continue; }
    const h = H_RE.exec(line);
    if (h) { flushPara(); flushList(); blocks.push({ t: "h", level: h[1].length, c: parseInline(h[2]) }); continue; }
    const ul = UL_RE.exec(line);
    if (ul) {
      flushPara();
      if (!list || list.t !== "ul") { flushList(); list = { t: "ul", start: 1, items: [] }; }
      list.items.push(parseInline(ul[1]));
      continue;
    }
    const ol = OL_RE.exec(line);
    if (ol) {
      flushPara();
      if (!list || list.t !== "ol") { flushList(); list = { t: "ol", start: Number(ol[1]) || 1, items: [] }; }
      list.items.push(parseInline(ol[2]));
      continue;
    }
    if (list && /^\s{2,}\S/.test(raw)) { // continuation of the last list item
      const items = list.items;
      items[items.length - 1] = [...items[items.length - 1], { t: "text", v: " " }, ...parseInline(line.trim())];
      continue;
    }
    flushList();
    para.push(parseInline(line));
  }
  flushPara();
  flushList();
  return blocks;
}

/** Plain text for short snippets (evidence quotes, previews). */
export function stripMarkdown(text: string): string {
  return (text ?? "")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .replace(/(?<![\w*])\*([^\s*][^*\n]*?)\*(?![\w*])/g, "$1")
    .replace(/^\s{0,6}#{1,6}\s+/gm, "")
    .replace(/^\s{0,6}[-*•]\s+/gm, "• ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** Safe href: only http(s). */
export function safeHref(href: string): string | null {
  return /^https?:\/\//i.test(href) ? href : null;
}
