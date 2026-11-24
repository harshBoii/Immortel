import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401 } from "@/lib/visibility/apiAuth";

/** Seed unconfirmed facts from Brand entity, offerings and shop prices. The owner confirms them. */
export async function POST() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const companyId = auth.companyId;
  const [be, shop, woo, existing] = await Promise.all([
    prisma.brandEntity.findUnique({ where: { companyId }, include: { offerings: { where: { isActive: true }, take: 10 } } }),
    prisma.shopifyProduct.findMany({ where: { companyId }, select: { title: true, priceMinAmount: true, currencyCode: true }, take: 200 }),
    prisma.wooCommerceProduct.findMany({ where: { companyId }, select: { title: true, priceMinAmount: true, currencyCode: true }, take: 200 }),
    prisma.brandFact.findMany({ where: { companyId }, select: { key: true } }),
  ]);
  const have = new Set(existing.map((e) => e.key));
  const seeds: Array<{ key: string; label: string; value: string; severity?: string }> = [];
  if (be?.foundedYear) seeds.push({ key: "founded_year", label: "Founded", value: String(be.foundedYear) });
  if (be?.headquartersCity) seeds.push({ key: "headquarters", label: "Headquarters", value: [be.headquartersCity, be.headquartersCountry].filter(Boolean).join(", ") });
  if (be?.category) seeds.push({ key: "category", label: "Category", value: be.category });
  if (be?.offerings.length) seeds.push({ key: "products", label: "Products", value: be.offerings.map((o) => o.name).join(", ") });
  const prices = [...shop, ...woo].map((p) => ({ v: Number(p.priceMinAmount), c: p.currencyCode })).filter((p) => Number.isFinite(p.v) && p.v > 0);
  if (prices.length) {
    const min = prices.reduce((a, b) => (b.v < a.v ? b : a));
    seeds.push({ key: "starting_price", label: "Starting price", value: `${min.c === "INR" ? "₹" : (min.c ?? "") + " "}${min.v.toLocaleString("en-IN")}`, severity: "URGENT" });
  }
  let created = 0;
  for (const s of seeds) {
    if (have.has(s.key)) continue;
    await prisma.brandFact.create({ data: { companyId, key: s.key, label: s.label, value: s.value, origin: "SEEDED", confirmed: false, severity: s.severity ?? "NORMAL" } });
    created++;
  }
  return NextResponse.json({ created });
}
