import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { decryptJson } from "@/lib/askai/crypto";
import { Badge, Card, Page, fmtDate } from "@/app/components/visibility/ui";
import { ChatActions } from "@/app/components/visibility/AskAiActions";
import { Markdown } from "@/app/components/visibility/Markdown";

export const dynamic = "force-dynamic";
const LABEL: Record<string, string> = { CHATGPT: "ChatGPT", PERPLEXITY: "Perplexity", GEMINI: "Gemini", CLAUDE: "Claude" };

export default async function ChatDetail({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const { id } = await params;
  const s = await prisma.askAiSession.findFirst({ where: { id, companyId: session.companyId }, include: { messages: { orderBy: { createdAt: "asc" } }, forms: { orderBy: { shownAt: "asc" } }, site: { select: { name: true } } } });
  if (!s) notFound();
  const lead = s.leadId ? await prisma.lead.findUnique({ where: { id: s.leadId }, select: { name: true, phone: true, email: true } }) : null;
  const signals = (s.signals as Array<{ key: string; value: string; quote?: string; source?: string }> | null) ?? [];
  const reasons = (s.scoreReasons as string[] | null) ?? [];
  const path = (() => { try { return new URL(s.pageUrl).pathname; } catch { return s.pageUrl; } })();
  return (
    <Page title={`Chat · ${s.country ?? "—"} · started on ${path}`} subtitle={`${fmtDate(s.startedAt)} · ${s.site.name}`} actions={<ChatActions sessionId={s.id} canCall={Boolean(lead?.phone)} />}>
      <div className="space-y-4">
        {s.optedOut ? <Card><p className="text-sm text-muted-foreground">The visitor opted out, so this chat wasn&apos;t saved. Only anonymous counts are kept.</p></Card> : (
          <Card title="Summary">
            <p className="text-sm leading-relaxed" data-testid="chat-summary">{s.summary ?? "Summary is written after 10 minutes of inactivity."}</p>
            <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <p><b>Score {s.score ?? "—"}</b> {s.stage ? <Badge tone={s.stage === "HOT" || s.stage === "QUALIFIED" ? "good" : "neutral"}>{s.stage}</Badge> : null}<span className="block text-xs text-muted-foreground">because: {reasons.join(" · ") || "—"}</span></p>
              <p className="text-xs"><b className="text-sm">Contact</b><br />{lead ? `${lead.name}${lead.phone ? ` · ${lead.phone}` : ""}${lead.email ? ` · ${lead.email}` : ""}` : "Not shared"}</p>
              <p className="text-xs sm:col-span-2"><b className="text-sm">Fields</b><br />{signals.length ? signals.map((x) => <span key={x.key} className="mr-2 inline-block" title={x.quote ? `“${x.quote}”` : "from a form step"}>{x.key.replace(/_/g, " ")} = {x.value} <span className="text-muted-foreground">({x.source === "form" ? "form" : "chat"})</span></span>) : "—"}</p>
              {s.objections.length ? <p className="text-xs"><b className="text-sm">Objections</b><br />{s.objections.join(", ")}</p> : null}
              {s.nextStep ? <p className="text-xs"><b className="text-sm">Next step</b><br />{s.nextStep}</p> : null}
              {s.competitorsMentioned.length ? <p className="text-xs"><b className="text-sm">Competitors mentioned</b><br />{s.competitorsMentioned.join(", ")}</p> : null}
              {s.unanswered.length ? <p className="text-xs"><b className="text-sm">Unanswered</b><br />{s.unanswered.join(" · ")}</p> : null}
            </div>
          </Card>
        )}
        <Card title="Transcript">
          <ol className="space-y-2 text-sm">
            {s.messages.map((m) => (
              <li key={m.id} className={`rounded-lg p-2.5 ${m.role === "VISITOR" ? "bg-primary/5" : m.role === "ENGINE" ? "bg-background/60" : "border border-dashed border-[var(--glass-border)]"}`}>
                <p className="mb-0.5 text-[11px] text-muted-foreground">
                  {m.role === "VISITOR" ? ((m.meta as { initial?: boolean })?.initial ? "Visitor picked" : "Visitor") : m.role === "ENGINE" ? `${LABEL[m.engine ?? ""] ?? m.engine} (API)` : m.role === "FORM_RECEIPT" ? "Form submitted" : `From ${s.site.name}${m.brandKind ? ` · ${m.brandKind.replace("_", " ")}` : ""}`}
                  {" · "}{fmtDate(m.createdAt)}{m.redacted ? " · personal details removed before sending to engines" : ""}
                </p>
                {m.role === "ENGINE" || m.role === "BRAND" ? <div className={m.role === "ENGINE" ? "max-h-72 overflow-y-auto pr-1" : ""}><Markdown text={m.text} compact /></div> : <p className="whitespace-pre-wrap">{m.text}</p>}
              </li>
            ))}
          </ol>
          {s.forms.length ? <div className="mt-3 border-t border-[var(--glass-border)] pt-2 text-xs text-muted-foreground">Form steps: {s.forms.map((f) => `${f.formId} step ${f.step + 1} ${f.submittedAt ? `✓ submitted${f.durationMs ? ` (${Math.round(f.durationMs / 1000)} s)` : ""}` : f.skippedAt ? "skipped" : "shown"}${f.valuesEnc ? ` · ${Object.keys(decryptJson<Record<string, unknown>>(f.valuesEnc)).join("/")}` : ""}`).join(" · ")}</div> : null}
        </Card>
        <p className="text-xs"><Link href="/ask-ai/conversations" className="hover:underline">← All conversations</Link></p>
      </div>
    </Page>
  );
}
