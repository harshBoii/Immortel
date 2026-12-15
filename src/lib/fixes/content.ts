/**
 * Content for "missing answer" fixes: the two ways to fix one.
 *
 *  - AI mode: Floatic writes the whole article from the company's Data Mine (profile, offerings, intelligence,
 *    sources, shop products, confirmed facts) via the AEO page pipeline. Nothing outside Data Mine is fed in:
 *    no placeholder competitors or differentiators.
 *  - Manual mode: the owner pastes their own text. We publish their words; the engine only pulls a title,
 *    headings, a description and FAQ pairs out of that text and flags what it lacks. If the engine can't be
 *    reached, simple built-in checks run instead.
 *
 * Either way the result is stored on the fix as `payload.article`, and as `payload.draft` (title, html,
 * FAQ JSON-LD) which is what publishing to WordPress / Webflow already uses.
 */
import { prisma } from "@/lib/prisma";
import { enginePost } from "@/lib/visibility/engineService";
import { minimalMarkdownToHtml } from "@/lib/markdown/minimalMarkdownToHtml";
import { stripMarkdown } from "@/lib/markdown/mini";
import { incrementUsage } from "@/lib/subscription/increment-usage";

export type ArticleIssue = { code: string; severity: "high" | "medium"; message: string; fix: string };
export type Article = {
  mode: "ai" | "manual";
  question: string;
  title: string;
  slug: string;
  seoDescription: string;
  markdown: string;
  html: string;
  headings: string[];
  faq: Array<{ q: string; a: string }>;
  faqJsonLd: Record<string, unknown> | null;
  issues: ArticleIssue[];
  /** Short honest line about where the content came from. */
  basis: string;
  createdAt: string;
};

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "answer";

function faqJsonLd(faq: Article["faq"]): Record<string, unknown> | null {
  if (!faq.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: stripMarkdown(f.a) } })),
  };
}

async function loadContentFix(fixId: string, companyId: string) {
  const fix = await prisma.fix.findFirst({ where: { id: fixId, companyId } });
  if (!fix) throw new Error("Fix not found");
  if (fix.type !== "MISSING_CONTENT") throw new Error("Only missing-answer fixes have an article");
  if (!["DRAFT", "IN_REVIEW", "APPROVED"].includes(fix.status)) throw new Error("This fix is already published");
  const question = String((fix.payload as { query?: string }).query ?? "").trim();
  if (!question) throw new Error("This fix has no question to answer");
  return { fix, question };
}

async function saveArticle(fix: { id: string; status: string; payload: unknown }, article: Article, note: string) {
  const draft = { title: article.title, html: article.html, faqJsonLd: article.faqJsonLd, grounded: true, note: article.basis };
  // A new article always needs a fresh approval.
  const status = fix.status === "APPROVED" ? "DRAFT" : fix.status;
  await prisma.fix.update({
    where: { id: fix.id },
    data: {
      payload: { ...(fix.payload as object), article, draft } as object,
      status,
      ...(status !== fix.status ? { approvedAt: null, approvedBy: null } : {}),
    },
  });
  await prisma.fixEvent.create({ data: { fixId: fix.id, actor: "system", fromStatus: fix.status, toStatus: status, note } });
}

/* ------------------------------------------------------------------ AI mode */

type GeneratorPage = {
  slug?: string | null;
  seoTitle?: string | null;
  headline?: string | null;
  body?: string | null;
  seoDescription?: string | null;
  faq?: unknown;
};

/** Everything Data Mine knows, in the shape the AEO page pipeline expects. No invented fallbacks. */
async function dataMinePayload(companyId: string, question: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    include: {
      brandEntity: { include: { sameAsLinks: true, offerings: { where: { isActive: true } }, intelligence: true } },
      aeoGenerationProfiles: { orderBy: { createdAt: "asc" }, take: 1 },
      geoDataSources: { where: { isActive: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!company?.brandEntity) throw new Error("Fill in your company profile in Data Mine first, so we have something true to write from.");
  const be = company.brandEntity;
  const profile = company.aeoGenerationProfiles[0] ?? null;

  const [shop, woo, facts] = await Promise.all([
    prisma.shopifyProduct.findMany({ where: { companyId }, select: { title: true, description: true, priceMinAmount: true, currencyCode: true }, take: 100 }),
    prisma.wooCommerceProduct.findMany({ where: { companyId }, select: { title: true, priceMinAmount: true, currencyCode: true }, take: 100 }),
    prisma.brandFact.findMany({ where: { companyId, confirmed: true, validTo: null }, select: { label: true, value: true } }),
  ]);
  const price = (a?: unknown, c?: string | null) => (a != null && String(a).trim() ? ` | Price: ${c ? `${c} ` : ""}${a}` : "");
  const products = [
    ...shop.map((p) => ({ name: p.title ?? "", description: `${p.description ?? ""}${price(p.priceMinAmount, p.currencyCode)}`.trim() })),
    ...woo.map((p) => ({ name: p.title ?? "", description: price(p.priceMinAmount, p.currencyCode).replace(/^ \| /, "") })),
    ...be.offerings.map((o) => ({ name: o.name, description: o.description ?? "" })),
  ].filter((p) => p.name);

  let productDocs = be.intelligence?.productDocs ?? "";
  let marketResearch = be.intelligence?.marketResearch ?? "";
  let customerFeedback = be.intelligence?.customerFeedback ?? "";
  for (const s of company.geoDataSources) {
    const content = s.rawContent?.trim();
    if (!content || /^https?:\/\/\S+$/.test(content)) continue; // a bare URL isn't knowledge
    const label = (s.label ?? "").toLowerCase();
    if (/feedback|testimonial|review/.test(label)) customerFeedback += `\n\n${content}`;
    else if (/research|market|competitor|analysis/.test(label)) marketResearch += `\n\n${content}`;
    else productDocs += `\n\n${content}`;
  }
  if (facts.length) productDocs += `\n\nConfirmed facts:\n${facts.map((f) => `- ${f.label}: ${f.value}`).join("\n")}`;

  return {
    base_url: profile?.baseUrl ?? company.website ?? "",
    same_as_links: be.sameAsLinks.map((l) => l.url),
    locale: profile?.locale ?? "en",
    cluster_id: profile?.clusterId ?? null,
    published_at: null,
    entity: {
      name: be.canonicalName || company.name,
      oneLiner: be.oneLiner ?? company.description ?? "",
      website: company.website ?? "",
      offerings: products,
      differentiators: [...new Set(be.offerings.flatMap((o) => o.differentiators))],
      competitors: [...new Set(be.offerings.flatMap((o) => o.competitors))],
    },
    intelligence: { product_docs: productDocs.trim(), market_research: marketResearch.trim(), customer_feedback: customerFeedback.trim() },
    query: question,
    // Required by the pipeline; a single answer page has no topic cluster to link into.
    topic: null,
    topic_pages: [],
    topic_page_names: [],
    content_type: "BLOG",
    page_type: /\bvs\.?\b|\bversus\b|\balternatives?\b/i.test(question) ? "COMPARISON" : "USE_CASE",
    existing_slugs: profile?.existingSlugs ?? [],
  };
}

export async function writeAiArticle(fixId: string, companyId: string): Promise<Article> {
  const { fix, question } = await loadContentFix(fixId, companyId);
  const base = process.env.MICROSERVICE_URL;
  if (!base) throw new Error("The writing service isn't configured (MICROSERVICE_URL)");
  const payload = await dataMinePayload(companyId, question);

  const res = await fetch(`${base.replace(/\/$/, "")}/aeo/page`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(280_000),
  });
  if (!res.ok) {
    console.error("[fixes/content] /aeo/page", res.status, (await res.text().catch(() => "")).slice(0, 1000));
    throw new Error(
      res.status >= 500 ? "The writing service is having trouble. Try again in a minute." : `The writing service couldn't take this request (${res.status}).`
    );
  }
  const out = (await res.json()) as { page?: GeneratorPage | null; slug?: string | null; status?: string; rejection_reason?: string | null };
  const page = out.page;
  if (!page?.body?.trim()) {
    throw new Error(
      out.rejection_reason
        ? `We couldn't write this from your Data Mine: ${out.rejection_reason}`
        : "We couldn't write this from your Data Mine. Add more about your business there, or write it yourself."
    );
  }

  const faq = (Array.isArray(page.faq) ? page.faq : [])
    .map((f) => {
      const o = f as Record<string, unknown>;
      return { q: String(o.question ?? o.q ?? "").trim(), a: String(o.answer ?? o.a ?? "").trim() };
    })
    .filter((f) => f.q && f.a)
    .slice(0, 8);
  const title = (page.headline || page.seoTitle || question).trim();
  const article: Article = {
    mode: "ai",
    question,
    title,
    slug: page.slug || out.slug || slugify(title),
    seoDescription: (page.seoDescription ?? "").trim(),
    markdown: page.body,
    html: minimalMarkdownToHtml(page.body),
    headings: (page.body.match(/^#{2,3}\s+(.+)$/gm) ?? []).map((h) => h.replace(/^#+\s+/, "")),
    faq,
    faqJsonLd: faqJsonLd(faq),
    issues: [],
    basis: "Written by Floatic only from your Data Mine. Read it before approving.",
    createdAt: new Date().toISOString(),
  };
  await saveArticle(fix, article, "Article written by Floatic (AI mode)");
  await incrementUsage(companyId, "seoPageGeneration").catch(() => null);
  return article;
}

/* -------------------------------------------------------------- manual mode */

type Review = { title: string; seoDescription: string; headings: string[]; faq: Article["faq"]; issues: ArticleIssue[] };

/** Plain checks that need no AI; always applied, and the whole review if the engine is unreachable. */
function basicChecks(text: string, question: string, brand: string): ArticleIssue[] {
  const issues: ArticleIssue[] = [];
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words < 80) {
    issues.push({ code: "TOO_THIN", severity: "high", message: `It's only ${words} words, which is too short for an AI to quote with confidence.`, fix: "Aim for at least 120 words that answer the question fully." });
  }
  if (brand && !text.toLowerCase().includes(brand.toLowerCase())) {
    issues.push({ code: "NO_BRAND", severity: "medium", message: `“${brand}” isn't mentioned, so an AI can't tell the answer is yours.`, fix: `Name ${brand} in the first few sentences.` });
  }
  const qWords = new Set(question.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
  const opening = new Set(text.slice(0, 400).toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
  const overlap = qWords.size ? [...qWords].filter((w) => opening.has(w)).length / qWords.size : 1;
  if (overlap < 0.3) {
    issues.push({ code: "NO_DIRECT_ANSWER", severity: "high", message: "The opening doesn't clearly answer the question.", fix: "Start with a one- or two-sentence direct answer, then add detail." });
  }
  if (!/\d/.test(text)) {
    issues.push({ code: "NO_SPECIFICS", severity: "medium", message: "There are no concrete details like prices, sizes or numbers.", fix: "Add the specifics buyers look for (price, size, delivery time, location)." });
  }
  return issues;
}

function basicStructure(text: string, question: string): Omit<Review, "issues"> {
  const headings = (text.match(/^#{1,3}\s+(.+)$/gm) ?? []).map((h) => h.replace(/^#+\s+/, "").trim()).slice(0, 8);
  const firstPara = text.split(/\n\s*\n/).map((p) => p.replace(/^#+\s+.*$/gm, "").trim()).find(Boolean) ?? "";
  const firstSentence = firstPara.split(/(?<=[.!?])\s/)[0] ?? "";
  return {
    title: headings[0] ?? question.replace(/\?*$/, "").replace(/^\w/, (c) => c.toUpperCase()),
    seoDescription: firstSentence.slice(0, 155),
    headings,
    faq: firstPara ? [{ q: question, a: firstPara.slice(0, 600) }] : [],
  };
}

export async function reviewManualArticle(fixId: string, companyId: string, text: string): Promise<Article> {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (clean.length < 20) throw new Error("Paste the answer you want to publish first.");
  if (clean.length > 20000) throw new Error("That's too long for one answer. Keep it under about 3,000 words.");
  const { fix, question } = await loadContentFix(fixId, companyId);
  const [be, company, facts] = await Promise.all([
    prisma.brandEntity.findUnique({ where: { companyId }, select: { canonicalName: true } }),
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
    prisma.brandFact.findMany({ where: { companyId, confirmed: true, validTo: null }, select: { label: true, value: true } }),
  ]);
  const brand = be?.canonicalName || company?.name || "";

  let review: Review;
  let engineUsed = true;
  try {
    review = await enginePost<Review>("/content/manual-review", { text: clean, question, brandName: brand, facts }, 90_000);
  } catch {
    engineUsed = false;
    review = { ...basicStructure(clean, question), issues: [] };
  }
  // Built-in checks always run; the engine's findings win when both report the same problem.
  const seen = new Set(review.issues.map((i) => i.code));
  const issues = [...review.issues, ...basicChecks(clean, question, brand).filter((i) => !seen.has(i.code))];

  const title = review.title || basicStructure(clean, question).title;
  const article: Article = {
    mode: "manual",
    question,
    title,
    slug: slugify(title),
    seoDescription: review.seoDescription,
    markdown: clean,
    html: minimalMarkdownToHtml(clean),
    headings: review.headings,
    faq: review.faq,
    faqJsonLd: faqJsonLd(review.faq),
    issues,
    basis: engineUsed
      ? "Your own words. We only added the title, headings, description and FAQ markup, taken from your text."
      : "Your own words. Title and description were taken from your text (basic check; the full review is unavailable right now).",
    createdAt: new Date().toISOString(),
  };
  await saveArticle(fix, article, "Owner's answer added (manual mode)");
  return article;
}
