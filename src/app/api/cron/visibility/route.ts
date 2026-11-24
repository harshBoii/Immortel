import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { startRunBatch } from "@/lib/visibility/runBatch";
import { queuePresenceCheck } from "@/lib/sources/refresh";

export const maxDuration = 300;

/**
 * Weekly measurement: one SCHEDULED batch per company with active prompts and no batch in 7 days.
 * Also queues monthly presence re-checks. Auth: Authorization: Bearer $CRON_SECRET.
 */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const weekAgo = new Date(Date.now() - 7 * 86400_000);
  // Opt-in only: companies that have run AI Visibility at least once, or have an Ask AI site.
  // (Existing companies' legacy prompts are never measured automatically — that would be a paid run.)
  const [ran, withSite] = await Promise.all([
    prisma.runBatch.groupBy({ by: ["companyId"] }),
    prisma.site.groupBy({ by: ["companyId"] }),
  ]);
  const optedIn = new Set([...ran.map((r) => r.companyId), ...withSite.map((s) => s.companyId)]);
  const companies = (await prisma.prompt.groupBy({ by: ["companyId"], where: { companyId: { in: [...optedIn] }, isActive: true } }));
  const started: string[] = [];
  const skipped: string[] = [];
  for (const { companyId } of companies) {
    if (!companyId) continue;
    const recent = await prisma.runBatch.findFirst({ where: { companyId, createdAt: { gt: weekAgo } } });
    if (recent) { skipped.push(companyId); continue; }
    try {
      await startRunBatch(companyId, { trigger: "SCHEDULED" });
      started.push(companyId);
    } catch (e) {
      console.error("[cron:visibility]", companyId, e);
    }
    if (started.length >= 20) break; // spread load across cron runs
  }
  const stale = await prisma.companySource.findMany({
    where: { OR: [{ lastCheckedAt: null }, { lastCheckedAt: { lt: new Date(Date.now() - 30 * 86400_000) } }] },
    select: { companyId: true, normalizedUrl: true }, take: 200,
  });
  const byCompany = new Map<string, string[]>();
  for (const s of stale) byCompany.set(s.companyId, [...(byCompany.get(s.companyId) ?? []), s.normalizedUrl]);
  for (const [companyId, urls] of byCompany) await queuePresenceCheck(companyId, urls.slice(0, 40)).catch(() => null);
  return NextResponse.json({ started, skipped: skipped.length, presenceQueued: stale.length });
}
