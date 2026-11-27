import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, errorMessage } from "@/lib/visibility/apiAuth";
import { enginePost } from "@/lib/visibility/engineService";

export const maxDuration = 300;

type SiteFact = { key: string; label: string; value: string; quote: string; sourceUrl: string; severity: string };
type SiteFactsResult = { pages: Array<{ url: string; chars: number; rendered: boolean }>; facts: SiteFact[]; extracted: number };

/**
 * Suggest brand facts. All suggestions are unconfirmed — the owner confirms each one before it is used to
 * flag wrong answers.
 *  1. From the company's own website (Python service renders the pricing/about/FAQ pages; every fact comes
 *     with the exact quote and page URL, verified on the page).
 *  2. From the company profile (Data Mine) and shop prices, for facts the website didn't state.
 * Existing facts (confirmed or not) are never overwritten.
 */
export async function POST() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const companyId = auth.companyId;
  const [company, websiteSource, be, shop, woo, existing] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true, website: true } }),
    prisma.geoDataSource.findFirst({ where: { companyId, sourceType: "URL", label: "Website URL", isActive: true }, orderBy: { createdAt: "desc" }, select: { rawContent: true } }),
    prisma.brandEntity.findUnique({ where: { companyId }, include: { offerings: { where: { isActive: true }, take: 10 } } }),
    prisma.shopifyProduct.findMany({ where: { companyId }, select: { title: true, priceMinAmount: true, currencyCode: true }, take: 200 }),
    prisma.wooCommerceProduct.findMany({ where: { companyId }, select: { title: true, priceMinAmount: true, currencyCode: true }, take: 200 }),
    prisma.brandFact.findMany({ where: { companyId }, select: { id: true, key: true, origin: true, confirmed: true, validTo: true } }),
  ]);
  const have = new Set(existing.map((e) => e.key));
  const website = company?.website || websiteSource?.rawContent?.trim() || null;
  const brandName = be?.canonicalName || company?.name || "";

  let site: SiteFactsResult | null = null;
  let siteError: string | null = null;
  if (website) {
    try {
      site = await enginePost<SiteFactsResult>("/facts/from-website", { websiteUrl: website, brandName, maxPages: 6 }, 240_000);
    } catch (e) {
      siteError = errorMessage(e);
    }
  }

  let fromWebsite = 0;
  for (const f of site?.facts ?? []) {
    const data = {
      label: f.label.slice(0, 255), value: f.value, origin: "WEBSITE", confirmed: false,
      severity: ["URGENT", "HIGH", "NORMAL"].includes(f.severity) ? f.severity : "NORMAL",
      sourceUrl: f.sourceUrl.slice(0, 2000), sourceQuote: f.quote,
    };
    // A quoted fact from the website replaces an unreviewed suggestion for the same key (a profile/shop guess,
    // or an earlier website read — the site may have changed). Confirmed facts and anything the owner entered
    // or edited (origin USER) are never touched.
    const guess = existing.find((e) => e.key === f.key && !e.validTo && !e.confirmed && ["SEEDED", "SHOP", "WEBSITE"].includes(e.origin));
    if (guess) {
      await prisma.brandFact.update({ where: { id: guess.id }, data });
      fromWebsite++;
      continue;
    }
    if (have.has(f.key)) continue;
    await prisma.brandFact.create({ data: { companyId, key: f.key.slice(0, 64), ...data } });
    have.add(f.key);
    fromWebsite++;
  }

  const seeds: Array<{ key: string; label: string; value: string; severity?: string; origin: string }> = [];
  if (be?.foundedYear) seeds.push({ key: "founded_year", label: "Founded", value: String(be.foundedYear), origin: "SEEDED" });
  if (be?.headquartersCity) seeds.push({ key: "headquarters", label: "Headquarters", value: [be.headquartersCity, be.headquartersCountry].filter(Boolean).join(", "), origin: "SEEDED" });
  if (be?.category) seeds.push({ key: "category", label: "Category", value: be.category, origin: "SEEDED" });
  if (be?.offerings.length) seeds.push({ key: "products", label: "Products", value: be.offerings.map((o) => o.name).join(", "), origin: "SEEDED" });
  const prices = [...shop, ...woo].map((p) => ({ v: Number(p.priceMinAmount), c: p.currencyCode })).filter((p) => Number.isFinite(p.v) && p.v > 0);
  if (prices.length) {
    const min = prices.reduce((a, b) => (b.v < a.v ? b : a));
    seeds.push({ key: "starting_price", label: "Starting price", value: `${min.c === "INR" ? "₹" : (min.c ?? "") + " "}${min.v.toLocaleString("en-IN")}`, severity: "URGENT", origin: "SHOP" });
  }
  let fromProfile = 0;
  for (const s of seeds) {
    if (have.has(s.key)) continue;
    await prisma.brandFact.create({ data: { companyId, key: s.key, label: s.label, value: s.value, origin: s.origin, confirmed: false, severity: s.severity ?? "NORMAL" } });
    have.add(s.key);
    fromProfile++;
  }

  return NextResponse.json({
    created: fromWebsite + fromProfile, fromWebsite, fromProfile,
    website, pagesRead: site?.pages ?? [], siteError,
  });
}
