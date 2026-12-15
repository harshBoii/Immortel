import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { parseMarkdown, type Inline } from "@/lib/markdown/mini";
import type { ArticleForExport } from "./export";

const styles = StyleSheet.create({
  page: { paddingVertical: 48, paddingHorizontal: 52, fontSize: 11, lineHeight: 1.55, color: "#111827", fontFamily: "Helvetica" },
  title: { fontSize: 22, fontFamily: "Helvetica-Bold", marginBottom: 8 },
  desc: { fontSize: 11, color: "#4b5563", marginBottom: 18 },
  h: { fontFamily: "Helvetica-Bold", marginTop: 12, marginBottom: 4 },
  p: { marginBottom: 8 },
  li: { flexDirection: "row", marginBottom: 3 },
  bullet: { width: 12 },
  faqTitle: { fontSize: 14, fontFamily: "Helvetica-Bold", marginTop: 18, marginBottom: 6 },
  q: { fontFamily: "Helvetica-Bold", marginTop: 6 },
});

/** The built-in PDF font (Helvetica) only covers Latin text: spell out ₹, drop what it can't draw. */
const pdfSafe = (s: string) =>
  s.replace(/₹\s?/g, "Rs. ").replace(/[^\u0009\u000A\u0020-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, "");

const plain = (c: Inline[]): string =>
  pdfSafe(c.map((i) => ("v" in i ? i.v : "c" in i ? plain((i as { c: Inline[] }).c) : "")).join(""));

/** The article as a printable PDF: title, description, body and FAQ. */
export function ArticlePdf({ article }: { article: ArticleForExport }) {
  const blocks = parseMarkdown(article.markdown);
  return (
    <Document title={article.title}>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>{pdfSafe(article.title)}</Text>
        {article.seoDescription ? <Text style={styles.desc}>{pdfSafe(article.seoDescription)}</Text> : null}
        {blocks.map((b, i) => {
          if (b.t === "h") {
            if (b.level === 1 && plain(b.c).trim() === article.title.trim()) return null;
            return <Text key={i} style={[styles.h, { fontSize: b.level <= 2 ? 15 : 13 }]}>{plain(b.c)}</Text>;
          }
          if (b.t === "p") return <Text key={i} style={styles.p}>{b.lines.map(plain).join("\n")}</Text>;
          if (b.t === "ul" || b.t === "ol")
            return (
              <View key={i} style={{ marginBottom: 8 }}>
                {b.items.map((it, j) => (
                  <View key={j} style={styles.li}>
                    <Text style={styles.bullet}>{b.t === "ol" ? `${b.start + j}.` : "•"}</Text>
                    <Text style={{ flex: 1 }}>{plain(it)}</Text>
                  </View>
                ))}
              </View>
            );
          return null;
        })}
        {article.faq.length ? (
          <View>
            <Text style={styles.faqTitle}>Frequently asked questions</Text>
            {article.faq.map((f, i) => (
              <View key={i}>
                <Text style={styles.q}>{pdfSafe(f.q)}</Text>
                <Text style={styles.p}>{pdfSafe(f.a)}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Page>
    </Document>
  );
}
