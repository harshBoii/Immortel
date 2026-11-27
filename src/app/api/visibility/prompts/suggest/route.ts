import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad, errorMessage } from "@/lib/visibility/apiAuth";
import { enginePost } from "@/lib/visibility/engineService";

export const maxDuration = 120;

export type SuggestedPrompt = { query: string; set: string; reason: string; footer: boolean };

/**
 * Suggested buyer questions to track, from the company profile (Data Mine) and the competitors added there.
 * Nothing is saved: the owner picks which ones to add.
 */
export async function POST() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const companyId = auth.companyId;
  const [company, be, rivals, existing] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
    prisma.brandEntity.findUnique({ where: { companyId }, include: { offerings: { where: { isActive: true }, take: 10 } } }),
    prisma.companyRival.findMany({ where: { companyId }, select: { rivalCompany: { select: { name: true, brandEntity: { select: { canonicalName: true } } } } } }),
    prisma.prompt.findMany({ where: { companyId }, select: { query: true }, take: 200, orderBy: { createdAt: "desc" } }),
  ]);
  if (!be) return bad("Fill in your company profile first (Data Mine → Auto-fill from website).", 409);
  const profile = {
    brandName: be.canonicalName || company?.name || "",
    oneLiner: be.oneLiner, category: be.category, industry: be.industry,
    offerings: be.offerings.map((o) => o.name),
    audiences: be.targetAudiences, city: be.headquartersCity, country: be.headquartersCountry,
  };
  const competitors = rivals.map((r) => r.rivalCompany.brandEntity?.canonicalName || r.rivalCompany.name).filter(Boolean);
  try {
    const d = await enginePost<{ prompts: SuggestedPrompt[] }>("/prompts/suggest", { profile, competitors, existing: existing.map((p) => p.query), count: 15 }, 90_000);
    return NextResponse.json({ prompts: d.prompts, competitors });
  } catch (e) {
    return bad(errorMessage(e), 502);
  }
}
