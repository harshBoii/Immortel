import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";
import { presentAudit } from "@/lib/crawler/present";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  const audit = await prisma.crawlerAudit.findFirst({ where: { id, companyId: auth.companyId }, include: { pages: true } });
  if (!audit) return bad("Not found", 404);
  return NextResponse.json({ audit: presentAudit(audit) });
}
