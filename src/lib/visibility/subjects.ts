import { prisma } from "@/lib/prisma";

export type VisibilitySubject = {
  name: string;
  aliases: string[];
  domains: string[];
  isSelf: boolean;
  companyId: string;
};

function domainFrom(url?: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.includes("://") ? url : `https://${url}`);
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

/** Brand + fixed competitor list (CompanyRival), with aliases and domains for matching. */
export async function loadSubjects(companyId: string): Promise<VisibilitySubject[]> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true, name: true, domain: true, website: true,
      brandEntity: { select: { canonicalName: true, aliases: true } },
      rivals: {
        select: {
          rivalCompany: {
            select: { id: true, name: true, domain: true, website: true, brandEntity: { select: { aliases: true, canonicalName: true } } },
          },
        },
      },
    },
  });
  if (!company) throw new Error("Company not found");
  const selfName = company.brandEntity?.canonicalName?.trim() || company.name;
  const self: VisibilitySubject = {
    name: selfName,
    aliases: [...new Set([company.name, ...(company.brandEntity?.aliases ?? [])].filter((a) => a && a !== selfName))],
    domains: [company.domain, domainFrom(company.website)].filter((d): d is string => Boolean(d)),
    isSelf: true,
    companyId: company.id,
  };
  const rivals: VisibilitySubject[] = company.rivals
    .map((r) => r.rivalCompany)
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .map((c) => ({
      name: c.brandEntity?.canonicalName?.trim() || c.name,
      aliases: [...new Set([c.name, ...(c.brandEntity?.aliases ?? [])])].filter((a) => a !== (c.brandEntity?.canonicalName?.trim() || c.name)),
      domains: [c.domain, domainFrom(c.website)].filter((d): d is string => Boolean(d)),
      isSelf: false,
      companyId: c.id,
    }));
  return [self, ...rivals];
}

/** Confirmed brand facts with previous values (for OUTDATED detection). */
export async function loadFactsForClaims(companyId: string) {
  const facts = await prisma.brandFact.findMany({ where: { companyId }, orderBy: { validFrom: "desc" } });
  const current = facts.filter((f) => f.confirmed && !f.validTo);
  return current.map((f) => ({
    key: f.key,
    label: f.label,
    value: f.value,
    unit: f.unit,
    history: facts.filter((o) => o.key === f.key && o.validTo).map((o) => ({ value: o.value, validTo: o.validTo })),
  }));
}
