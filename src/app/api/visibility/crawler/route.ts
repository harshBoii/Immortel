import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";
import { normalizeDomain, startAudit } from "@/lib/crawler/audit";

export async function GET() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const audits = await prisma.crawlerAudit.findMany({ where: { companyId: auth.companyId }, orderBy: { createdAt: "desc" }, take: 20 });
  return NextResponse.json({ audits });
}

export async function POST(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const b = await request.json().catch(() => ({}));
  const company = await prisma.company.findUnique({ where: { id: auth.companyId }, select: { domain: true, website: true } });
  const input = String(b.domain || company?.website || company?.domain || "");
  const domain = normalizeDomain(input);
  if (!domain) return bad("Add your website domain first");
  const scheme = input.startsWith("http://") ? "http" : "https";
  const audit = await startAudit({ companyId: auth.companyId, domain, kind: "FULL", maxPages: b.maxPages, scheme });
  return NextResponse.json({ audit });
}
