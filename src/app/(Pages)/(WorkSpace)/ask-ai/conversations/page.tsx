import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { conversationsDashboard } from "@/lib/askai/dashboard";
import { pct, rangeText } from "@/lib/visibility/metrics";
import { Badge, Card, Empty, LinkButton, Page, Table, fmtDate } from "@/app/components/visibility/ui";
import { DigestButton } from "@/app/components/visibility/AskAiActions";

export const dynamic = "force-dynamic";

const STAGE_TONE: Record<string, "good" | "warn" | "neutral" | "info"> = { QUALIFIED: "good", HOT: "good", WARM: "warn", NEW: "neutral" };

export default async function ConversationsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const days = Math.min(90, Number((await searchParams).days ?? 7) || 7);
  const d = await conversationsDashboard(session.companyId, days);
  if (!d) return <Page title="Ask AI · Conversations"><Empty title="Install the Ask AI widget first" action={<LinkButton href="/ask-ai/setup" primary>Set up the widget</LinkButton>}>Visitors ask AI about you in your site&apos;s footer, see real engine answers, chat, and you get a summary of every chat here.</Empty></Page>;
  const f = d.funnel;
  const steps: Array<[string, number]> = [["Footer views", f.views], ["Clicks", f.clicks], ["Answer views", f.answerViews], ["Chats", f.chats], ["Form opened", f.formOpened], ["Contact given", f.contacts], ["Hot", f.hot]];
  return (
    <Page title="Ask AI · Conversations" subtitle={`Last ${days} days across ${d.sites.map((s) => s.name).join(", ")}`} actions={<>
      {[7, 30].map((n) => <LinkButton key={n} href={`/ask-ai/conversations?days=${n}`}>{n} days</LinkButton>)}
      <DigestButton />
    </>}>
      <div className="space-y-4">
        <Card>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" data-testid="funnel">
            {steps.map(([label, n], i) => <span key={label} className="whitespace-nowrap">{i ? <span className="mx-1 text-muted-foreground">→</span> : null}<span className="text-muted-foreground">{label}</span> <b className="tabular-nums">{n.toLocaleString()}</b></span>)}
          </div>
          {d.engineInChats.n ? (
            <p className="mt-2 text-xs text-muted-foreground">In follow-ups, engines named you in <b className="text-foreground">{pct(d.engineInChats.rate)}</b> of replies ({rangeText(d.engineInChats.range)}, n = {d.engineInChats.n}){d.engineInChats.rivals.map((r) => ` · ${r.name} ${pct(r.rate)}`).join("")}. Visitor chats, not a controlled sample.</p>
          ) : null}
        </Card>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card title="This period, in short">
            {d.digest ? <>
              <p className="text-sm leading-relaxed">{d.digest.text}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Digest of {d.digest.chats} chats · {fmtDate(d.digest.createdAt)}</p>
            </> : <p className="text-sm text-muted-foreground">No digest yet. It&apos;s written daily from chat summaries, or press Refresh digest.</p>}
          </Card>
          <Card title="What visitors ask">
            {(d.digest?.clusters as Array<{ label: string; count: number; examples?: string[] }> | undefined)?.length ? (
              <ul className="space-y-1.5 text-sm">{(d.digest!.clusters as Array<{ label: string; count: number; examples?: string[] }>).slice(0, 6).map((c) => (
                <li key={c.label} className="flex items-center gap-2"><span className="flex-1 truncate">{c.label}</span><span className="h-1.5 rounded-full bg-primary/60" style={{ width: `${Math.min(120, c.count * 6)}px` }} /><span className="w-8 text-right tabular-nums text-muted-foreground">{c.count}</span></li>
              ))}</ul>
            ) : <p className="text-sm text-muted-foreground">Topics appear once chats are summarised.</p>}
          </Card>
          <Card title="Unanswered (→ Fix queue)" aside={<Link href="/visibility/fixes" className="text-xs text-muted-foreground hover:underline">Fix queue →</Link>}>
            {d.unanswered.length ? <ul className="space-y-1 text-sm">{d.unanswered.map(([q, n]) => <li key={q}>“{q}” <span className="text-muted-foreground">×{n}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">Nothing unanswered.</p>}
          </Card>
          <Card title="Competitors visitors mention · objections · forms">
            <p className="text-sm">{d.competitors.length ? d.competitors.map(([n, c]) => `${n} ${c}`).join(" · ") : "No competitors mentioned yet."}</p>
            <p className="mt-2 text-sm text-muted-foreground">{d.objections.length ? `Objections: ${d.objections.slice(0, 4).map(([o, c]) => `${o} (${c})`).join(", ")}` : "No objections yet."}</p>
            <p className="mt-2 text-sm text-muted-foreground">Forms: offered {d.forms.offered} · opened {d.forms.opened} · sent {d.forms.submitted}{d.forms.dropoff.length ? ` · drop-off: ${d.forms.dropoff.map(([x]) => x).join(", ")}` : ""}</p>
          </Card>
        </div>
        <Card title="Chats" aside={<a href="/api/ask-ai/export?kind=chats" className="text-xs text-muted-foreground hover:underline">Export CSV</a>}>
          {!d.sessions.length ? <p className="text-sm text-muted-foreground">No chats yet.</p> : (
            <Table head={["Chat", "Score", "Stage", "Summary"]}>
              {d.sessions.map((s) => (
                <tr key={s.id} data-testid="chat-row">
                  <td className="whitespace-nowrap px-2 py-2"><Link href={`/ask-ai/conversations/${s.id}`} className="hover:underline">{s.stage === "HOT" || s.stage === "QUALIFIED" ? "🔥 " : ""}{s.country ?? "—"} · {(() => { try { return new URL(s.pageUrl).pathname; } catch { return s.pageUrl; } })()}</Link><div className="text-[11px] text-muted-foreground">{fmtDate(s.startedAt)}</div></td>
                  <td className="px-2 py-2 tabular-nums">{s.optedOut ? "—" : s.score ?? "—"}</td>
                  <td className="px-2 py-2">{s.optedOut ? <Badge>opted out</Badge> : s.stage ? <Badge tone={STAGE_TONE[s.stage]}>{s.stage}</Badge> : "—"}</td>
                  <td className="max-w-[420px] px-2 py-2 text-sm text-foreground/85">{s.optedOut ? <span className="text-muted-foreground">Not saved (visitor opted out)</span> : s.summary ?? <span className="text-muted-foreground">{s.visitorTurns ? "Summary after 10 min idle" : "Viewed answers only"}</span>}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </Page>
  );
}
