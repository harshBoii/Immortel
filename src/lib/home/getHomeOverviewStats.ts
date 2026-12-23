import { prisma } from "@/lib/prisma";
import { availableEngines } from "@/lib/visibility/engineService";
import { ENGINE_LABEL, type Engine } from "@/lib/visibility/metrics";

/** Live workspace numbers shown on the Info page. */
export type HomeOverviewSnapshot = {
  companyName: string;
  engines: string[];
  activePrompts: number;
  competitors: number;
  confirmedFacts: number;
  openFixes: number;
  lastMeasuredAt: Date | null;
  widgetStatus: string | null;
};

export async function getHomeOverviewStats(companyId: string): Promise<HomeOverviewSnapshot> {
  const [company, engines, activePrompts, competitors, confirmedFacts, openFixes, lastRun, site] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
    availableEngines().catch(() => []),
    prisma.prompt.count({ where: { companyId, isActive: true } }),
    prisma.companyRival.count({ where: { companyId } }),
    prisma.brandFact.count({ where: { companyId, confirmed: true, validTo: null } }),
    prisma.fix.count({ where: { companyId, status: { in: ["DRAFT", "IN_REVIEW", "APPROVED"] } } }),
    prisma.runBatch.findFirst({ where: { companyId, status: "DONE" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.site.findFirst({ where: { companyId }, orderBy: { createdAt: "asc" }, select: { status: true } }),
  ]);
  return {
    companyName: company?.name?.trim() || "—",
    engines: engines.map((e) => ENGINE_LABEL[e as Engine] ?? e),
    activePrompts,
    competitors,
    confirmedFacts,
    openFixes,
    lastMeasuredAt: lastRun?.createdAt ?? null,
    widgetStatus: site?.status ?? null,
  };
}
