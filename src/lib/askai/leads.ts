/**
 * Form submissions → session signals → Lead (deduplicated by email/phone) → follow-up + alerts.
 * Contact data is encrypted at rest and never forwarded to engines.
 */
import type { AskAiSession, Site } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { escapeHtml, sendEmail } from "@/lib/email/send";
import { encryptJson } from "./crypto";
import { maskContact, splitPii, validateStep, type FormDef } from "./forms";
import { scoreLead, type IntentFlags } from "./scoring";
import { siteForms, siteQualification } from "./site";
import { brandKnowledge } from "./knowledge";

type Signal = { key: string; value: string; quote?: string; source?: "chat" | "form" };

export async function submitFormStep(site: Site, session: AskAiSession, input: {
  formId: string; step: number; values: Record<string, unknown>; trigger: string; durationMs?: number; final: boolean;
}) {
  if (session.optedOut) return { ok: false as const, error: "Chat saving is off, so details can't be stored. Turn it back on to share details." };
  const k = await brandKnowledge(site.companyId);
  const form: FormDef | undefined = siteForms(site, k.brandName).find((f) => f.id === input.formId);
  if (!form) return { ok: false as const, error: "Unknown form" };
  const step = form.steps[input.step];
  if (!step) return { ok: false as const, error: "Unknown step" };
  const errors = validateStep(step, input.values);
  if (Object.keys(errors).length) return { ok: false as const, errors };

  const { pii, qual } = splitPii(step, input.values);
  await prisma.askAiFormSubmission.create({
    data: {
      sessionId: session.id, formId: form.id, trigger: input.trigger.slice(0, 32), step: input.step,
      valuesEnc: Object.keys(pii).length ? encryptJson(pii) : null, qualValues: qual as object,
      openedAt: new Date(Date.now() - (input.durationMs ?? 0)), submittedAt: new Date(), durationMs: input.durationMs ?? null,
    },
  });

  // Merge qualification answers into the session's signals (form beats chat).
  const prev = (session.signals as Signal[] | null) ?? [];
  const by = new Map(prev.map((s) => [s.key, s]));
  for (const [key, value] of Object.entries(qual)) by.set(key, { key, value: Array.isArray(value) ? value.join(", ") : String(value), source: "form" });
  const signals = [...by.values()];

  let leadId = session.leadId;
  if (Object.keys(pii).length) leadId = await upsertLead(site, session, pii as { name?: string; phone?: string; email?: string }, signals);

  const required = siteQualification(site).filter((q) => q.required).map((q) => q.key);
  const scored = scoreLead({
    fit: session.fit ?? 0.5, intent: (session.intentFlags as IntentFlags) ?? {}, visitorTurns: session.visitorTurns, returnVisit: Boolean((session.intentFlags as { returnVisit?: boolean } | null)?.returnVisit),
    contactGiven: Boolean(leadId), requiredFieldsComplete: required.every((r) => signals.some((s) => s.key === r)), signals,
  });
  await prisma.askAiSession.update({
    where: { id: session.id },
    data: { signals, leadId, score: scored.score, stage: scored.stage, scoreReasons: scored.reasons, lastActivityAt: new Date() },
  });
  if (leadId) {
    await prisma.lead.update({ where: { id: leadId }, data: { intentScore: scored.score, stage: scored.stage, scoreReasons: scored.reasons } });
  }

  const nextStep = input.step + 1 < form.steps.length ? input.step + 1 : null;
  let receipt: string | null = null;
  if (nextStep == null || input.final) {
    const allQual = signals.filter((s) => s.source === "form").map((s) => s.value);
    receipt = [form.receipt, ...allQual, Object.keys(pii).length ? maskContact(pii) : ""].filter(Boolean).join(" · ");
    await prisma.askAiMessage.create({ data: { sessionId: session.id, role: "FORM_RECEIPT", text: receipt, meta: { formId: form.id } } });
    if (form.thankYou) await prisma.askAiMessage.create({ data: { sessionId: session.id, role: "BRAND", brandKind: "handoff", text: form.thankYou } });
    if (leadId && (scored.stage === "HOT" || scored.stage === "QUALIFIED")) await hotLeadFollowUp(site, session, leadId, scored);
  }
  return { ok: true as const, nextStep, receipt, thankYou: nextStep == null ? form.thankYou : null, stage: scored.stage };
}

export async function skipForm(session: AskAiSession, formId: string, step: number, trigger: string) {
  await prisma.askAiFormSubmission.create({ data: { sessionId: session.id, formId, trigger: trigger.slice(0, 32), step, skippedAt: new Date() } });
  await prisma.askAiSession.update({ where: { id: session.id }, data: { lastSkipAtTurn: session.visitorTurns } });
}

async function upsertLead(site: Site, session: AskAiSession, pii: { name?: string; phone?: string; email?: string }, signals: Signal[]) {
  const email = pii.email?.toLowerCase().trim() || null;
  const phone = pii.phone?.replace(/[^\d+]/g, "") || null;
  const existing = await prisma.lead.findFirst({
    where: { companyId: site.companyId, OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] },
  });
  const notes = signals.map((s) => `${s.key}: ${s.value}`).join("; ");
  if (existing) {
    const l = await prisma.lead.update({
      where: { id: existing.id },
      data: {
        name: existing.name === "Website visitor" && pii.name ? pii.name : existing.name, email: existing.email ?? email, phone: existing.phone ?? phone,
        askAiSessionId: session.id, tags: [...new Set([...existing.tags, "ask-ai"])], lastContactAt: new Date(),
        notes: [existing.notes, `Ask AI: ${notes}`].filter(Boolean).join("\n").slice(0, 4000),
      },
    });
    return l.id;
  }
  const l = await prisma.lead.create({
    data: {
      companyId: site.companyId, name: pii.name?.slice(0, 255) || "Website visitor", phone, email, source: "ask_ai_widget",
      city: null, tags: ["ask-ai"], notes: notes ? `Ask AI: ${notes}` : null, askAiSessionId: session.id, stage: "NEW",
    },
  });
  return l.id;
}

async function hotLeadFollowUp(site: Site, session: AskAiSession, leadId: string, scored: { score: number; stage: string; reasons: string[] }) {
  const open = await prisma.followUp.findFirst({ where: { leadId, status: "PENDING", customReason: "Ask AI hot lead" } });
  if (!open) {
    await prisma.followUp.create({
      data: { companyId: site.companyId, leadId, reason: "OTHER", customReason: "Ask AI hot lead", dueAt: new Date(Date.now() + 2 * 3600_000), priority: "HIGH" },
    });
  }
  const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { name: true } });
  const title = `🔥 Hot lead from Ask AI: ${lead?.name ?? "Website visitor"} (${scored.score})`;
  const message = `${scored.reasons.slice(0, 4).join(" · ")}. Started on ${session.pageUrl}.`;
  await prisma.notification.create({ data: { companyId: site.companyId, type: "ask_ai_hot_lead", title: title.slice(0, 255), message } });
  const company = await prisma.company.findUnique({ where: { id: site.companyId }, select: { email: true } });
  const to = site.alertRecipients.length ? site.alertRecipients : company?.email ? [company.email] : [];
  if (to.length) {
    await sendEmail({
      to, subject: title,
      html: `<p>${escapeHtml(message)}</p><p><a href="${process.env.NEXT_PUBLIC_APP_URL ?? ""}/ask-ai/conversations/${session.id}">Open the chat</a></p>`,
    });
  }
}

/** Opt-out: stop storing, delete what this chat stored, keep only anonymous counts. */
export async function optOutSession(session: AskAiSession) {
  await prisma.$transaction([
    prisma.askAiMessage.deleteMany({ where: { sessionId: session.id } }),
    prisma.askAiFormSubmission.deleteMany({ where: { sessionId: session.id } }),
    prisma.lead.deleteMany({ where: { askAiSessionId: session.id, source: "ask_ai_widget" } }),
    prisma.askAiSession.update({
      where: { id: session.id },
      data: {
        optedOut: true, leadId: null, signals: [], summary: null, summaryJson: undefined, scoreReasons: [], score: null, stage: null,
        objections: [], competitorsMentioned: [], unanswered: [], topics: [], nextStep: null, intentFlags: undefined,
      },
    }),
    prisma.consentChoice.create({ data: { sessionId: session.id, choice: "OPTED_OUT", noticeVersion: 1, pageUrl: session.pageUrl } }),
  ]);
}

/** Delete every chat and Ask AI lead tied to an email address for this company. */
export async function forgetByEmail(companyId: string, email: string) {
  const leads = await prisma.lead.findMany({ where: { companyId, email: email.toLowerCase().trim(), source: "ask_ai_widget" }, select: { id: true, askAiSessionId: true } });
  const sessionIds = leads.map((l) => l.askAiSessionId).filter((s): s is string => Boolean(s));
  await prisma.$transaction([
    prisma.askAiSession.deleteMany({ where: { id: { in: sessionIds }, companyId } }),
    prisma.lead.deleteMany({ where: { id: { in: leads.map((l) => l.id) } } }),
  ]);
  return { leads: leads.length, sessions: sessionIds.length };
}
