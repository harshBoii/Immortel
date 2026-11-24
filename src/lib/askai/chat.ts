/**
 * One visitor follow-up turn. Streams events to the widget:
 *   guard → engine_start × N → engine_done × N → brand_note* → brand_answer? → form_offer? → state → done
 * Follow-ups go to the engines (via the engine service, which strips personal data, applies the topic
 * guard and moderation). The brand layer only adds fact notes, form offers and fallback answers.
 */
import type { AskAiSession, Site } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enginePost, engineStream, type AnswerAnalysis, type EngineAnswer } from "@/lib/visibility/engineService";
import { loadSubjects } from "@/lib/visibility/subjects";
import { ENGINE_LABEL, type Engine } from "@/lib/visibility/metrics";
import { brandKnowledge } from "./knowledge";
import { engineBudgetRemaining, openInEngineUrl, persistAnswer } from "./answers";
import { scoreLead, shouldOfferForm, type IntentFlags } from "./scoring";
import { siteForms, siteQualification } from "./site";
import type { FormDef } from "./forms";

export type Send = (event: string, data: unknown) => void;

type Signal = { key: string; value: string; quote?: string; source?: "chat" | "form" };

export async function sessionTranscript(sessionId: string) {
  return prisma.askAiMessage.findMany({ where: { sessionId }, orderBy: { createdAt: "asc" } });
}

/** Per-engine thread: the visitor turns sent to that engine and that engine's replies (last 6 pairs). */
export function buildThreads(messages: Array<{ role: string; text: string; engine: Engine | null; meta: unknown }>, engines: Engine[]) {
  const threads: Record<string, Array<{ role: "user" | "assistant"; content: string }>> = {};
  for (const e of engines) {
    const t: Array<{ role: "user" | "assistant"; content: string }> = [];
    let pendingUser: string | null = null;
    for (const m of messages) {
      const meta = (m.meta ?? {}) as { engines?: string[] };
      if (m.role === "VISITOR" && (meta.engines ?? []).includes(e)) pendingUser = m.text;
      if (m.role === "ENGINE" && m.engine === e && pendingUser) {
        t.push({ role: "user", content: pendingUser }, { role: "assistant", content: m.text.slice(0, 4000) });
        pendingUser = null;
      }
    }
    threads[e] = t.slice(-12);
  }
  return threads;
}

export function prefillFor(form: FormDef, signals: Signal[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const step of form.steps) for (const f of step.fields) {
    if (f.pii) continue;
    const s = signals.find((x) => x.key === f.key);
    if (!s) continue;
    if (f.options?.length) {
      const v = s.value.toLowerCase();
      const opt = f.options.find((o) => o.toLowerCase() === v) ?? f.options.find((o) => v.includes(o.toLowerCase()) || o.toLowerCase().includes(v));
      if (opt) out[f.key] = opt;
    } else out[f.key] = s.value;
  }
  return out;
}

// Events come from our own engine service; their shapes are documented in agent/engines/routes.py.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function* parseSse(res: Response): AsyncGenerator<{ event: string; data: any }> {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    let idx: number;
    while ((idx = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      let event = "message";
      const data: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).trim());
      }
      if (!data.length) continue;
      try {
        yield { event, data: JSON.parse(data.join("\n")) };
      } catch {
        /* ignore malformed */
      }
    }
  }
}

export async function runChatTurn(site: Site, session: AskAiSession, input: { text: string; engines: Engine[] }, send: Send) {
  const allowedEngines = (site.followUpEngines.length ? site.followUpEngines : site.engines) as Engine[];
  const engines = [...new Set(input.engines)].filter((e) => allowedEngines.includes(e)).slice(0, site.maxEnginesPerMsg);
  const question = session.questionPromptId
    ? (await prisma.prompt.findUnique({ where: { id: session.questionPromptId }, select: { query: true } }))?.query ?? ""
    : "";
  const continueLinks = (allowedEngines.length ? allowedEngines : site.engines).map((e) => ({ engine: e, label: ENGINE_LABEL[e as Engine], url: openInEngineUrl(e as Engine, input.text) }));

  if (!input.text.trim()) return send("error", { message: "Empty message" });
  if (!engines.length) return send("error", { message: "Pick at least one engine" });
  if (session.visitorTurns >= site.maxMsgsPerChat) {
    send("limit", { reason: "chat_cap", continue: continueLinks });
    return offerFallbackContact(site, session, send, "limit");
  }
  if (!(await engineBudgetRemaining(site, engines.length))) {
    send("limit", { reason: "budget", continue: continueLinks });
    return offerFallbackContact(site, session, send, "limit");
  }

  const k = await brandKnowledge(site.companyId);
  const subjects = await loadSubjects(site.companyId);
  const history = await sessionTranscript(session.id);
  const threads = buildThreads(history, engines);

  const stream = await engineStream("/engines/chat", {
    engines, threads, text: input.text, locale: session.locale ?? "en-IN", locationHint: session.country ?? "IN",
    guard: { brandName: k.brandName, category: k.category, contextQuestion: question, strictness: site.topicGuard },
    subjects: subjects.map(({ name, aliases, domains, isSelf }) => ({ name, aliases, domains, isSelf })),
  }, AbortSignal.timeout(240_000));

  const replies: Array<{ engine: Engine; text: string; status: string }> = [];
  let cost = 0;
  let declined = false;
  for await (const ev of parseSse(stream)) {
    if (ev.event === "guard") {
      if (!ev.data.allowed) {
        declined = true;
        send("declined", { reason: ev.data.reason, message: declineMessage(ev.data.reason, k.brandName) });
        continue;
      }
      if (!session.optedOut) {
        await prisma.askAiMessage.create({
          data: { sessionId: session.id, role: "VISITOR", text: ev.data.text, redacted: (ev.data.redactions ?? []).length > 0, meta: { engines } },
        });
      }
      send("guard", { redactions: ev.data.redactions ?? [] });
    } else if (ev.event === "engine_start") {
      send("engine_start", { engine: ev.data.engine, label: ENGINE_LABEL[ev.data.engine as Engine] });
    } else if (ev.event === "engine_done") {
      const a = ev.data.answer as EngineAnswer;
      const an = ev.data.analysis as AnswerAnalysis | null;
      cost += a.costUsd || 0;
      replies.push({ engine: a.engine, text: a.text, status: a.status });
      let executionId: string | null = null;
      if (a.status === "OK" && session.questionPromptId) {
        const exec = await persistAnswer(site.companyId, session.questionPromptId, null, a, an, "VISITOR_CHAT");
        executionId = exec.id;
      }
      if (!session.optedOut && a.status === "OK") {
        await prisma.askAiMessage.create({
          data: { sessionId: session.id, role: "ENGINE", engine: a.engine, text: a.text, executionId, costUsd: a.costUsd, meta: { model: a.model, sources: a.citations.slice(0, 6) } },
        });
      }
      send("engine_done", {
        engine: a.engine, label: ENGINE_LABEL[a.engine], model: a.model, status: a.status,
        text: a.status === "OK" ? a.text : "", error: a.status === "OK" ? null : "This engine is unavailable right now.",
        sources: a.citations.slice(0, 6).map((c) => ({ url: c.url, title: c.title, domain: hostname(c.url) })),
        generatedAt: new Date().toISOString(),
      });
    }
  }
  if (declined) {
    await prisma.askAiSession.update({ where: { id: session.id }, data: { lastActivityAt: new Date() } });
    return send("done", {});
  }

  // ── Brand layer ────────────────────────────────────────────────────────────
  const fresh = await prisma.askAiSession.findUniqueOrThrow({ where: { id: session.id } });
  const forms = siteForms(site, k.brandName);
  const transcript = (await sessionTranscript(session.id)).map((m) => ({ role: m.role, engine: m.engine, text: m.text }));
  if (session.optedOut) transcript.push({ role: "VISITOR", engine: null, text: input.text });
  const analysis = await enginePost<{
    signals: Signal[]; intent: IntentFlags; fit: number; competitorsMentioned: string[];
    factNotes: Array<{ engine: Engine; factKey: string; wrongValue: string; note: string }>;
    offerForm: { formId: string; message: string } | null; unanswered: string[];
  }>("/chat/turn", {
    brand: { name: k.brandName, oneLiner: k.oneLiner, icp: site.icpDescription || k.icp.join(", ") },
    qualificationFields: siteQualification(site), facts: k.facts.map((f) => ({ key: f.key, label: f.label, value: f.value })),
    forms: forms.map((f) => ({ id: f.id, label: f.label, fieldKeys: f.steps.flatMap((s) => s.fields.map((x) => x.key)) })),
    latestEngineReplies: replies.filter((r) => r.status === "OK").map((r) => ({ engine: r.engine, text: r.text.slice(0, 3000) })),
    transcript,
  }, 90_000).catch(() => null);

  const confirmedKeys = new Set(k.facts.map((f) => f.key));
  for (const note of analysis?.factNotes ?? []) {
    if (!confirmedKeys.has(note.factKey)) continue;
    const text = note.note.slice(0, 300);
    if (!session.optedOut) {
      await prisma.askAiMessage.create({ data: { sessionId: session.id, role: "BRAND", brandKind: "fact_note", engine: note.engine, text, meta: { factKey: note.factKey, wrongValue: note.wrongValue } } });
    }
    send("brand_note", { engine: note.engine, factKey: note.factKey, text });
  }

  let unanswered = analysis?.unanswered ?? [];
  if (!replies.some((r) => r.status === "OK")) {
    const fb = await enginePost<{ answer: string; known: boolean }>("/chat/brand-answer", {
      brandName: k.brandName, knowledge: k.text, question: input.text, tone: site.tone ?? undefined,
    }).catch(() => ({ answer: "", known: false }));
    const text = fb.known && fb.answer ? fb.answer : `I don't know that one yet. Want the ${k.brandName} team to answer?`;
    if (!fb.known) unanswered = [...unanswered, input.text];
    if (!session.optedOut) await prisma.askAiMessage.create({ data: { sessionId: session.id, role: "BRAND", brandKind: "answer", text } });
    send("brand_answer", { text, known: fb.known });
    if (!fb.known) await offerFallbackContact(site, fresh, send, "unanswered", false);
  }

  const prevSignals = ((fresh.signals as Signal[] | null) ?? []);
  const signals = mergeSignals(prevSignals, (analysis?.signals ?? []).map((s) => ({ ...s, source: "chat" as const })));
  const contactGiven = Boolean(fresh.leadId);
  const required = siteQualification(site).filter((q) => q.required).map((q) => q.key);
  const scored = scoreLead({
    fit: analysis?.fit ?? fresh.fit ?? 0.5, intent: { ...((fresh.intentFlags as IntentFlags) ?? {}), ...pickTrue(analysis?.intent ?? {}) },
    visitorTurns: fresh.visitorTurns + 1, returnVisit: Boolean((fresh.intentFlags as { returnVisit?: boolean } | null)?.returnVisit), contactGiven, requiredFieldsComplete: required.every((r) => signals.some((s) => s.key === r)), signals,
  });

  let offersShown = fresh.offersShown;
  if (analysis?.offerForm && shouldOfferForm({ offersShown, visitorTurns: fresh.visitorTurns + 1, lastSkipAtTurn: fresh.lastSkipAtTurn, contactGiven, optedOut: fresh.optedOut })) {
    const form = forms.find((f) => f.id === analysis.offerForm!.formId) ?? forms.find((f) => f.id === "pricing") ?? forms[0];
    if (form) {
      offersShown++;
      const message = analysis.offerForm.message.slice(0, 200);
      if (!session.optedOut) await prisma.askAiMessage.create({ data: { sessionId: session.id, role: "BRAND", brandKind: "form_offer", text: message, meta: { formId: form.id } } });
      send("form_offer", { formId: form.id, label: form.label, message, prefill: prefillFor(form, signals), trigger: "offer" });
    }
  }

  if (!session.optedOut) {
    await prisma.askAiSession.update({
      where: { id: session.id },
      data: {
        visitorTurns: { increment: 1 }, lastActivityAt: new Date(), costUsd: { increment: cost }, offersShown,
        score: scored.score, stage: scored.stage, scoreReasons: scored.reasons, fit: analysis?.fit ?? undefined,
        intentFlags: { ...((fresh.intentFlags as object) ?? {}), ...pickTrue(analysis?.intent ?? {}) }, signals,
        competitorsMentioned: [...new Set([...fresh.competitorsMentioned, ...(analysis?.competitorsMentioned ?? [])])].slice(0, 20),
        unanswered: [...new Set([...fresh.unanswered, ...unanswered])].slice(0, 20),
      },
    });
    if (fresh.leadId) {
      await prisma.lead.update({ where: { id: fresh.leadId }, data: { intentScore: scored.score, stage: scored.stage, scoreReasons: scored.reasons } }).catch(() => null);
    }
  } else {
    await prisma.askAiSession.update({ where: { id: session.id }, data: { visitorTurns: { increment: 1 }, lastActivityAt: new Date(), costUsd: { increment: cost } } });
  }
  send("state", { visitorTurns: fresh.visitorTurns + 1, remaining: Math.max(0, site.maxMsgsPerChat - fresh.visitorTurns - 1) });
  send("done", {});
}

async function offerFallbackContact(site: Site, session: AskAiSession, send: Send, trigger: string, finish = true) {
  if (!session.optedOut && !session.leadId) {
    const k = await brandKnowledge(site.companyId);
    const form = siteForms(site, k.brandName).find((f) => f.id === "contact");
    if (form) send("form_offer", { formId: form.id, label: form.label, message: `Leave your details and the ${k.brandName} team will reply.`, prefill: {}, trigger });
  }
  if (finish) send("done", {});
}

function declineMessage(reason: string | null, brand: string): string {
  if (reason === "moderation") return "Sorry, I can't help with that.";
  if (reason === "too_long") return "That message is a bit long. Could you shorten it?";
  return `I can only help with questions about ${brand} and choosing a product like it.`;
}

function mergeSignals(prev: Signal[], next: Signal[]): Signal[] {
  const by = new Map(prev.map((s) => [s.key, s]));
  for (const s of next) if (s.key && s.value && by.get(s.key)?.source !== "form") by.set(s.key, s);
  return [...by.values()].slice(0, 30);
}

function pickTrue(o: IntentFlags): IntentFlags {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== false && v != null)) as IntentFlags;
}

function hostname(u: string) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
}
