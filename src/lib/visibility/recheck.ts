import { prisma } from "@/lib/prisma";
import { WINDOW_DAYS } from "./metrics";
import { enginePost } from "./engineService";
import { loadFactsForClaims, loadSubjects } from "./subjects";
import { generateFixesForCompany } from "@/lib/fixes/generate";

type Claim = { factKey: string | null; statedValue: string; quote: string; verdict: string; likelySourceUrl?: string | null };

/**
 * Re-check stored answers (the metric window) against the brand facts as they are now: re-extract each
 * answer's claims and recompute verdicts, then refresh the fix queue. Needed whenever the owner confirms, edits
 * or removes facts after a run — otherwise "wrong fact" flags stay tied to the facts at run time. Costs one
 * analysis-model call per answer; no engine (ChatGPT/Claude) calls.
 */
export async function recheckAnswers(companyId: string): Promise<{ answers: number; claims: number }> {
  const since = new Date(Date.now() - WINDOW_DAYS * 86400_000);
  const [subjects, facts, company, execs] = await Promise.all([
    loadSubjects(companyId),
    loadFactsForClaims(companyId),
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
    prisma.promptExecution.findMany({
      where: { companyId, origin: "SCHEDULED", runBatchId: { not: null }, status: "OK", executedAt: { gte: since } },
      select: { id: true, response: true, sources: { select: { url: true, title: true, position: true }, orderBy: { position: "asc" } } },
    }),
  ]);
  const brandName = subjects[0]?.name ?? company?.name ?? "";
  let claims = 0;
  const queue = [...execs];
  // Analysis runs in parallel; database writes go one at a time (pooled connections are limited).
  let writes: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>) => (writes = writes.then(fn, fn)) as Promise<T>;
  const worker = async () => {
    for (let e = queue.shift(); e; e = queue.shift()) {
      const res = await enginePost<{ claims: Claim[] }>("/analyze/answer", {
        text: e.response, citations: e.sources.map((s) => ({ url: s.url, title: s.title ?? "", position: s.position })),
        subjects, facts, brandName,
      }, 120_000).catch(() => null);
      if (!res) continue; // keep the old claims if the re-check failed for this answer
      const id = e.id;
      await serial(() => prisma.$transaction([
        prisma.answerClaim.deleteMany({ where: { executionId: id } }),
        prisma.answerClaim.createMany({
          data: (res.claims ?? []).map((c) => ({
            executionId: id, companyId, factKey: c.factKey, statedValue: c.statedValue.slice(0, 1000),
            quote: c.quote.slice(0, 2000), verdict: c.verdict, likelySourceUrl: c.likelySourceUrl ?? null,
          })),
        }),
      ]));
      claims += res.claims?.length ?? 0;
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  await writes;
  await generateFixesForCompany(companyId);
  return { answers: execs.length, claims };
}
