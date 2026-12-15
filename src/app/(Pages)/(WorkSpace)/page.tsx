import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { overview, trend } from "@/lib/visibility/queries";
import { ENGINE_LABEL, MIN_N, THIN_N, pct, rangeText, type Engine } from "@/lib/visibility/metrics";
import { Badge, Card, Empty, HonestLabel, LinkButton, NotEnoughData, Page, RangeBar } from "@/app/components/visibility/ui";
import { RunNow } from "@/app/components/visibility/RunNow";
import { TrendChart } from "@/app/components/visibility/TrendChart";
import { SetupChecklist, getSetupSteps, readyToMeasure } from "@/app/components/visibility/SetupChecklist";

export const dynamic = "force-dynamic";

type Row = Awaited<ReturnType<typeof overview>>["rows"][number];

function delta(cur?: Row, prev?: Row) {
  if (!cur || !prev || cur.mentionRate == null || prev.mentionRate == null || cur.n < MIN_N || prev.n < MIN_N) return null;
  const d = Math.round((cur.mentionRate - prev.mentionRate) * 100);
  const outside = (cur.rangeLow ?? 0) > (prev.rangeHigh ?? 1) || (cur.rangeHigh ?? 1) < (prev.rangeLow ?? 0);
  return <span className={outside ? (d > 0 ? "text-emerald-600" : "text-red-600") : "text-muted-foreground"}>{d > 0 ? "▲" : d < 0 ? "▼" : "—"} {Math.abs(d)} pts{outside ? "" : " (within range)"}</span>;
}

function Tile({ label, row, kind, prev }: { label: string; row?: Row; kind: "mention" | "sov" | "own"; prev?: Row }) {
  if (!row) return <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4"><p className="text-xs text-muted-foreground">{label}</p><NotEnoughData n={0} /></div>;
  const value = kind === "mention" ? row.mentionRate : kind === "sov" ? row.sov : row.ownCitationRate;
  const range = kind === "mention" ? rangeText(row.rangeLow != null ? { low: row.rangeLow, high: row.rangeHigh! } : null) : kind === "own" ? rangeText(row.ownCitationLow != null ? { low: row.ownCitationLow, high: row.ownCitationHigh! } : null) : null;
  const thin = row.n >= THIN_N && row.n < MIN_N;
  return (
    <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4" data-testid={`tile-${kind}`}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {row.n < THIN_N ? <div className="mt-2"><NotEnoughData n={row.n} min={MIN_N} /></div> : (
        <>
          <p className={`mt-1 text-2xl font-bold tabular-nums ${thin ? "text-foreground/50" : "text-foreground"}`}>{pct(value)}</p>
          {thin ? <p className="text-[11px] text-amber-700 dark:text-amber-300">Thin data — treat as a rough range</p> : null}
          {kind === "mention" ? <p className="text-xs">{delta(row, prev)}</p> : null}
          <HonestLabel n={row.n} range={range} from={row.windowStart} to={row.windowEnd} note={kind === "sov" ? `${row.mentions} of your mentions vs tracked competitors` : undefined} />
        </>
      )}
    </div>
  );
}

export default async function VisibilityOverview() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const companyId = session.companyId;
  const [o, t, setupSteps] = await Promise.all([overview(companyId), trend(companyId), getSetupSteps(companyId)]);
  const self = (engine: string | null) => o.rows.find((r) => r.isSelf && r.engine === engine);
  const prev = (engine: string | null) => o.prevRows.find((r) => r.isSelf && r.engine === engine);
  const engines = [...new Set(o.rows.map((r) => r.engine).filter(Boolean))] as Engine[];
  const topRival = (engine: Engine) => o.rows.filter((r) => !r.isSelf && r.engine === engine).sort((a, b) => (b.mentionRate ?? 0) - (a.mentionRate ?? 0))[0];
  const all = self(null);

  return (
    <Page
      title="AI Visibility"
      subtitle={o.batch
        ? <>Last run {new Date(o.batch.createdAt).toLocaleString("en-IN")} · {o.prompts} prompts × {o.batch.engines.length} engines × {o.batch.samplesPerPrompt} samples · via API · method v{o.methodVersion?.formulaVersion ?? 1}</>
        : "Real answers from ChatGPT, Perplexity, Gemini and Claude via their APIs, with sample sizes and ranges."}
      actions={<RunNow lockedReason={readyToMeasure(setupSteps) ? null : "Finish the setup steps below first"} initial={o.running ? { ...o.running, createdAt: o.running.createdAt.toISOString() } : null} />}
    >
      <SetupChecklist steps={setupSteps} />
      {!o.rows.length ? (
        <Empty title="No measurements yet" action={o.prompts ? null : <LinkButton href="/visibility/prompts" primary>Add prompts</LinkButton>}>
          {o.prompts ? <>You have {o.prompts} active prompts. Press <b>Run now</b> to get real answers from {o.engines.map((e) => ENGINE_LABEL[e]).join(", ") || "the engines"}.</> : "Add the questions your buyers ask, then run the first measurement."}
        </Empty>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Mention rate (all engines)" row={all} kind="mention" prev={prev(null)} />
            <Tile label="Share of voice" row={all} kind="sov" />
            <Tile label="Your site cited" row={all} kind="own" />
            <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4">
              <p className="text-xs font-medium text-muted-foreground">Needs attention</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                <li><Link className="hover:underline" href="/visibility/accuracy">⚠ {o.wrongFacts} wrong or outdated fact{o.wrongFacts === 1 ? "" : "s"}</Link></li>
                <li><Link className="hover:underline" href="/visibility/crawler">🤖 {o.crawler ? `${o.crawler.pages.length} page(s) unreadable to GPTBot` : "Crawler check not run yet"}</Link></li>
                <li><Link className="hover:underline" href="/visibility/fixes">✓ {o.openFixes} fixes in the queue</Link></li>
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Card title="Mention rate by engine" className="lg:col-span-3" aside={<Link href="/visibility/competitors" className="text-xs text-muted-foreground hover:underline">All competitors →</Link>}>
              <div className="space-y-4">
                {engines.map((e) => {
                  const me = self(e);
                  const rival = topRival(e);
                  if (!me) return null;
                  return (
                    <div key={e}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">{ENGINE_LABEL[e]}</span>
                        {me.n < THIN_N ? <span className="text-muted-foreground">Not enough data yet (n={me.n})</span> : (
                          <span className="tabular-nums text-muted-foreground">You {pct(me.mentionRate)} ({rangeText({ low: me.rangeLow ?? 0, high: me.rangeHigh ?? 0 })}){rival ? ` · ${rival.subjectName} ${pct(rival.mentionRate)}` : ""}</span>
                        )}
                      </div>
                      <RangeBar value={me.mentionRate} low={me.rangeLow} high={me.rangeHigh} muted={me.n < MIN_N} />
                      {rival ? <div className="mt-1"><RangeBar value={rival.mentionRate} low={rival.rangeLow} high={rival.rangeHigh} tone="rival" muted={rival.n < MIN_N} /></div> : null}
                      <HonestLabel n={me.n} engine={ENGINE_LABEL[e]} from={me.windowStart} to={me.windowEnd} />
                    </div>
                  );
                })}
              </div>
            </Card>
            <Card title="Top fixes this week" className="lg:col-span-2" aside={<Link href="/visibility/fixes" className="text-xs text-muted-foreground hover:underline">Open fix queue →</Link>}>
              {o.fixes.length ? (
                <ol className="space-y-2 text-sm">
                  {o.fixes.map((f, i) => (
                    <li key={f.id} className="flex gap-2"><span className="text-muted-foreground">{i + 1}</span><Link href={`/visibility/fixes?id=${f.id}`} className="hover:underline">{f.title}</Link></li>
                  ))}
                </ol>
              ) : <p className="text-sm text-muted-foreground">No open fixes. They&apos;re generated after each run and crawler check.</p>}
            </Card>
          </div>

          <Card title="Trend · mention rate">
            <TrendChart
              metrics={t.metrics.map((m) => ({ ...m, computedAt: m.computedAt.toISOString() }))}
              annotations={[...t.annotations.map((a) => ({ at: a.at.toISOString(), kind: a.kind, label: a.label })), ...t.methods.slice(1).map((m) => ({ at: m.at.toISOString(), kind: "METHOD_CHANGE", label: `Method v${m.formulaVersion}` }))]}
            />
          </Card>

          {o.askAi ? (
            <Card title="Ask AI this week" aside={<Link href="/ask-ai/conversations" className="text-xs text-muted-foreground hover:underline">Open conversations →</Link>}>
              <p className="text-sm text-foreground/90">{o.askAi.views.toLocaleString()} footer views · {o.askAi.chats} chats · {o.askAi.contacts} contacts · <Badge tone={o.askAi.hot ? "good" : "neutral"}>🔥 {o.askAi.hot} hot leads</Badge></p>
            </Card>
          ) : null}
        </div>
      )}
    </Page>
  );
}
