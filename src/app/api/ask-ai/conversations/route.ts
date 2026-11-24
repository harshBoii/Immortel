import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401 } from "@/lib/visibility/apiAuth";

export async function GET(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const u = new URL(request.url);
  const days = Math.min(Number(u.searchParams.get("days") ?? 7) || 7, 90);
  const stage = u.searchParams.get("stage");
  const sessions = await prisma.askAiSession.findMany({
    where: { companyId: auth.companyId, startedAt: { gte: new Date(Date.now() - days * 86400_000) }, ...(stage ? { stage } : {}) },
    orderBy: [{ score: { sort: "desc", nulls: "last" } }, { startedAt: "desc" }],
    take: 200,
    select: { id: true, pageUrl: true, country: true, startedAt: true, score: true, stage: true, summary: true, optedOut: true, leadId: true, visitorTurns: true },
  });
  return NextResponse.json({ sessions });
}
