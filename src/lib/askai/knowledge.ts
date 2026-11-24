/** Brand knowledge used by the brand layer (fallback answers, drafts, llms.txt). Own data only. */
import { prisma } from "@/lib/prisma";

export async function brandKnowledge(companyId: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      name: true, website: true, description: true,
      brandEntity: {
        select: {
          canonicalName: true, oneLiner: true, about: true, industry: true, category: true, headquartersCity: true,
          headquartersCountry: true, foundedYear: true, targetAudiences: true,
          offerings: { where: { isActive: true }, select: { name: true, description: true, url: true, differentiators: true, useCases: true }, take: 20 },
          intelligence: { select: { productDocs: true } },
        },
      },
    },
  });
  if (!company) throw new Error("Company not found");
  const [facts, pages] = await Promise.all([
    prisma.brandFact.findMany({ where: { companyId, confirmed: true, validTo: null }, orderBy: { key: "asc" } }),
    prisma.aeoPage.findMany({ where: { companyId, status: "PUBLISHED" }, select: { title: true, description: true }, take: 20, orderBy: { publishedAt: "desc" } }),
  ]);
  const be = company.brandEntity;
  const brandName = be?.canonicalName?.trim() || company.name;
  const lines: string[] = [];
  lines.push(`${brandName}${be?.oneLiner ? ` — ${be.oneLiner}` : ""}`);
  if (be?.about || company.description) lines.push(String(be?.about || company.description));
  const meta = [be?.industry && `Industry: ${be.industry}`, be?.category && `Category: ${be.category}`,
    be?.headquartersCity && `HQ: ${be.headquartersCity}${be.headquartersCountry ? ", " + be.headquartersCountry : ""}`,
    be?.foundedYear && `Founded: ${be.foundedYear}`, company.website && `Website: ${company.website}`].filter(Boolean);
  if (meta.length) lines.push(meta.join(" · "));
  if (facts.length) {
    lines.push("Confirmed facts:");
    for (const f of facts) lines.push(`- ${f.label}: ${f.value}${f.unit ? " " + f.unit : ""}`);
  }
  for (const o of be?.offerings ?? []) {
    lines.push(`Offering: ${o.name}${o.description ? ` — ${o.description}` : ""}${o.differentiators?.length ? ` (Differentiators: ${o.differentiators.join("; ")})` : ""}${o.useCases?.length ? ` (Use cases: ${o.useCases.join("; ")})` : ""}`);
  }
  for (const p of pages) lines.push(`Page: ${p.title} — ${p.description}`);
  if (be?.intelligence?.productDocs) lines.push(`Product notes: ${be.intelligence.productDocs.slice(0, 4000)}`);
  const text = lines.join("\n").slice(0, 14000);
  const llmsTxt = [`# ${brandName}`, "", `> ${be?.oneLiner ?? company.description ?? ""}`.trim(), "",
    ...(facts.length ? ["## Key facts", ...facts.map((f) => `- ${f.label}: ${f.value}${f.unit ? " " + f.unit : ""}`), ""] : []),
    ...((be?.offerings ?? []).length ? ["## Products", ...(be?.offerings ?? []).map((o) => `- ${o.url ? `[${o.name}](${o.url})` : o.name}${o.description ? `: ${o.description}` : ""}`)] : []),
  ].join("\n");
  return { brandName, text, llmsTxt, facts, category: be?.category ?? be?.industry ?? "", oneLiner: be?.oneLiner ?? "", icp: be?.targetAudiences ?? [] };
}
