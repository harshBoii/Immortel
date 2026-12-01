import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";
import { newSiteKey, newToken } from "@/lib/askai/crypto";
import { availableEngines } from "@/lib/visibility/engineService";
import { cleanDomains } from "@/lib/askai/domains";

export async function GET() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const sites = await prisma.site.findMany({ where: { companyId: auth.companyId }, orderBy: { createdAt: "asc" } });
  return NextResponse.json({ sites });
}

export async function POST(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const b = await request.json().catch(() => ({}));
  const company = await prisma.company.findUnique({ where: { id: auth.companyId }, select: { name: true, domain: true, website: true } });
  const r = cleanDomains([String(b.domain || company?.domain || company?.website || "")]);
  if ("error" in r) return bad(r.error);
  const domain = r.domains[0];
  if (!domain) return bad("Add a domain for the site");
  const engines = (await availableEngines()).slice(0, 4);
  const site = await prisma.site.create({
    data: {
      companyId: auth.companyId, name: b.name || company?.name || domain, domains: [domain], siteKey: newSiteKey(), setupToken: newToken(),
      engines: engines.length ? engines : ["CHATGPT"], followUpEngines: engines.length ? engines : ["CHATGPT"],
      alertRecipients: [],
    },
  });
  return NextResponse.json({ site });
}
