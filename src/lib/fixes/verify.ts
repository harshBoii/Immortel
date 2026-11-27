/**
 * Verification for published fixes (treated vs control).
 *  - treated = prompts linked to the fix (evidence PROMPT/ANSWER, or payload.promptId)
 *  - control = prompts not linked to any published fix
 * VERIFIED only when the treated rate moved outside its before-range, with enough data, and more
 * than the control set moved. Never "verified" below the minimum sample.
 */
import { prisma } from "@/lib/prisma";
import { WINDOW_DAYS } from "@/lib/visibility/metrics";

import { classifyVerification, type RateWindow } from "./verifyRule";

export { classifyVerification };

async function windowCounts(companyId: string, promptIds: string[] | { notIn: string[] }, from: Date, to: Date): Promise<RateWindow> {
  const where = {
    companyId, origin: "SCHEDULED" as const, runBatchId: { not: null }, status: "OK", executedAt: { gte: from, lt: to },
    promptId: Array.isArray(promptIds) ? { in: promptIds } : { notIn: promptIds.notIn },
  };
  const [n, named] = await Promise.all([prisma.promptExecution.count({ where }), prisma.promptExecution.count({ where: { ...where, brandMentioned: true } })]);
  return { named, n };
}

export async function linkedPromptIds(fixId: string): Promise<string[]> {
  const fix = await prisma.fix.findUnique({ where: { id: fixId }, include: { evidence: true } });
  if (!fix) return [];
  const ids = new Set<string>();
  const p = fix.payload as { promptId?: string };
  if (p.promptId) ids.add(p.promptId);
  for (const e of fix.evidence) if (e.kind === "PROMPT") ids.add(e.refId);
  const answerIds = fix.evidence.filter((e) => e.kind === "ANSWER").map((e) => e.refId);
  if (answerIds.length) {
    for (const x of await prisma.promptExecution.findMany({ where: { id: { in: answerIds } }, select: { promptId: true } })) ids.add(x.promptId);
  }
  // Only real prompts (bounty ids are also stored as PROMPT evidence).
  const real = await prisma.prompt.findMany({ where: { id: { in: [...ids] } }, select: { id: true } });
  return real.map((r) => r.id);
}

/** After each batch: update every fix that is MEASURING. Fixes without linked prompts aren't measurable. */
export async function verifyMeasuringFixes(companyId: string) {
  const fixes = await prisma.fix.findMany({ where: { companyId, status: "MEASURING", publishedAt: { not: null } } });
  if (!fixes.length) return [];
  const published = await prisma.fix.findMany({ where: { companyId, publishedAt: { not: null } }, select: { id: true } });
  const allLinked = new Set<string>();
  for (const f of published) for (const id of await linkedPromptIds(f.id)) allLinked.add(id);
  const out: Array<{ id: string; status: string }> = [];
  for (const f of fixes) {
    const treated = await linkedPromptIds(f.id);
    const at = f.publishedAt!;
    if (!treated.length) {
      await prisma.fix.update({ where: { id: f.id }, data: { verification: { status: "NOT_MEASURABLE", reason: "This fix isn't linked to tracked prompts; check its effect manually.", computedAt: new Date().toISOString() } } });
      continue;
    }
    const start = new Date(at.getTime() - WINDOW_DAYS * 86400_000);
    const now = new Date();
    const [before, after, controlBefore, controlAfter] = await Promise.all([
      windowCounts(companyId, treated, start, at), windowCounts(companyId, treated, at, now),
      windowCounts(companyId, { notIn: [...allLinked] }, start, at), windowCounts(companyId, { notIn: [...allLinked] }, at, now),
    ]);
    const maxWaitReached = now.getTime() - at.getTime() > 6 * 7 * 86400_000;
    const r = classifyVerification(before, after, controlBefore, controlAfter, { maxWaitReached });
    await prisma.fix.update({
      where: { id: f.id },
      data: { status: r.status, verification: { ...r, before, after, controlBefore, controlAfter, computedAt: now.toISOString() } },
    });
    if (r.status !== "MEASURING") await prisma.fixEvent.create({ data: { fixId: f.id, actor: "system", fromStatus: "MEASURING", toStatus: r.status, note: r.reason } });
    out.push({ id: f.id, status: r.status });
  }
  return out;
}
