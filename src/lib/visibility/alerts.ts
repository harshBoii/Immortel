/**
 * Alerts after each batch: mention-rate drop beyond the range, a competitor rising beyond the
 * range, and urgent wrong facts. De-duplicated per day; delivered in-app and by email.
 */
import { prisma } from "@/lib/prisma";
import { escapeHtml, sendEmail } from "@/lib/email/send";
import { allow, dayKey } from "@/lib/askai/counters";
import { ENGINE_LABEL, pct, type Engine } from "./metrics";

type Alert = { key: string; title: string; message: string; urgent?: boolean };

export function compareForAlerts(
  latest: Array<{ subjectName: string; isSelf: boolean; engine: string | null; mentionRate: number | null; rangeLow: number | null; rangeHigh: number | null; n: number }>,
  previous: typeof latest
): Alert[] {
  const alerts: Alert[] = [];
  for (const cur of latest) {
    if (cur.n < 30 || cur.mentionRate == null) continue;
    const prev = previous.find((p) => p.subjectName === cur.subjectName && p.engine === cur.engine);
    if (!prev || prev.n < 30 || prev.mentionRate == null || prev.rangeLow == null || prev.rangeHigh == null) continue;
    const scope = cur.engine ? ENGINE_LABEL[cur.engine as Engine] : "all engines";
    if (cur.isSelf && cur.rangeHigh != null && cur.rangeHigh < prev.rangeLow) {
      alerts.push({
        key: `drop:${cur.engine ?? "all"}`,
        title: `Mention rate dropped on ${scope}`,
        message: `You were named in ${pct(cur.mentionRate)} of answers (n=${cur.n}), down from ${pct(prev.mentionRate)} (n=${prev.n}). The ranges don't overlap, so this is more than normal variation.`,
      });
    }
    if (!cur.isSelf && cur.rangeLow != null && cur.rangeLow > prev.rangeHigh) {
      alerts.push({
        key: `rival:${cur.subjectName}:${cur.engine ?? "all"}`,
        title: `${cur.subjectName} is rising on ${scope}`,
        message: `${cur.subjectName} now appears in ${pct(cur.mentionRate)} of answers (n=${cur.n}), up from ${pct(prev.mentionRate)}.`,
      });
    }
  }
  return alerts;
}

export async function evaluateAlerts(companyId: string) {
  const batches = await prisma.runBatch.findMany({
    where: { companyId, status: "DONE" }, orderBy: { createdAt: "desc" }, take: 2, select: { id: true },
  });
  const alerts: Alert[] = [];
  if (batches.length === 2) {
    const [latest, previous] = await Promise.all(
      batches.map((b) => prisma.visibilityMetric.findMany({ where: { companyId, runBatchId: b.id } }))
    );
    alerts.push(...compareForAlerts(latest, previous));
  }
  if (batches[0]) {
    const urgentKeys = new Set(
      (await prisma.brandFact.findMany({ where: { companyId, severity: "URGENT", validTo: null }, select: { key: true } })).map((f) => f.key)
    );
    const wrong = await prisma.answerClaim.findMany({
      where: { companyId, verdict: { in: ["CONTRADICTS", "OUTDATED"] }, execution: { runBatchId: batches[0].id } },
      select: { factKey: true, statedValue: true, verdict: true },
    });
    for (const w of wrong.filter((c) => c.factKey && urgentKeys.has(c.factKey))) {
      alerts.push({
        key: `fact:${w.factKey}`,
        urgent: true,
        title: `Engines state a wrong ${w.factKey?.replace(/_/g, " ")}`,
        message: `An engine said "${w.statedValue}" (${w.verdict.toLowerCase()}). See AI Visibility → Accuracy.`,
      });
    }
  }
  if (!alerts.length) return [];
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { email: true, name: true } });
  const delivered: Alert[] = [];
  for (const a of alerts) {
    // Rate-limit: one alert per key per company per day.
    if (!(await allow(`alert:${companyId}:${a.key}:${dayKey()}`, 1, 86400))) continue;
    await prisma.notification.create({
      data: { companyId, type: a.urgent ? "visibility_urgent" : "visibility_alert", title: a.title.slice(0, 255), message: a.message },
    });
    if (company?.email) {
      await sendEmail({
        to: company.email,
        subject: `${a.urgent ? "Urgent: " : ""}${a.title}`,
        html: `<p>${escapeHtml(a.message)}</p><p><a href="${process.env.NEXT_PUBLIC_APP_URL ?? ""}/visibility">Open AI Visibility</a></p>`,
      });
    }
    delivered.push(a);
  }
  return delivered;
}
