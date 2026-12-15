"use client";

export type ArticleForExport = {
  title: string;
  slug: string;
  seoDescription: string;
  markdown: string;
  html: string;
  faq: Array<{ q: string; a: string }>;
  faqJsonLd: Record<string, unknown> | null;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** A standalone HTML page: title, meta description, the article and its FAQ schema, ready to paste or upload. */
export function downloadHtml(a: ArticleForExport) {
  const body = /^<h1/i.test(a.html.trim()) ? a.html : `<h1>${esc(a.title)}</h1>\n${a.html}`;
  const faq = a.faq.length
    ? `\n<section>\n<h2>Frequently asked questions</h2>\n${a.faq.map((f) => `<h3>${esc(f.q)}</h3>\n<p>${esc(f.a)}</p>`).join("\n")}\n</section>`
    : "";
  const schema = a.faqJsonLd ? `\n<script type="application/ld+json">\n${JSON.stringify(a.faqJsonLd, null, 2).replace(/</g, "\\u003c")}\n</script>` : "";
  const doc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(a.title)}</title>
${a.seoDescription ? `<meta name="description" content="${esc(a.seoDescription)}">` : ""}${schema}
</head>
<body>
<article>
${body}${faq}
</article>
</body>
</html>
`;
  save(new Blob([doc], { type: "text/html;charset=utf-8" }), `${a.slug || "answer"}.html`);
}

export async function downloadPdf(a: ArticleForExport) {
  const [{ pdf }, { ArticlePdf }] = await Promise.all([import("@react-pdf/renderer"), import("./ArticlePdf")]);
  const blob = await pdf(<ArticlePdf article={a} />).toBlob();
  save(blob, `${a.slug || "answer"}.pdf`);
}
