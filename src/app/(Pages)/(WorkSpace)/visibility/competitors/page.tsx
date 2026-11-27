import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { competitorGrid } from "@/lib/visibility/queries";
import { ENGINE_LABEL, MIN_N, THIN_N, pct, rangeText, type Engine } from "@/lib/visibility/metrics";
import { Card, Empty, HonestLabel, LinkButton, Page, RangeBar, Table } from "@/app/components/visibility/ui";

export const dynamic = "force-dynamic";

export default async function CompetitorsPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const g = await competitorGrid(session.companyId);
  const scopes: Array<Engine | null> = [null, ...g.engines];
  return (
    <Page title="Competitors" subtitle="Share of voice and mention rate by engine, for your fixed competitor list. Every rate shows its range.">
      {!g.rows.length ? <Empty title="No data yet" action={<div className="flex flex-wrap justify-center gap-2"><LinkButton href="/geo/data-mine">Add competitors in Data Mine</LinkButton><LinkButton href="/visibility" primary>Run the first measurement</LinkButton></div>}>Competitors you add in Data Mine are measured in every run.</Empty> : (
        <div className="space-y-4">
          {scopes.map((e) => {
            const rows = g.rows.filter((r) => r.engine === e).sort((a, b) => (b.mentionRate ?? 0) - (a.mentionRate ?? 0));
            if (!rows.length) return null;
            const self = rows.find((r) => r.isSelf);
            const leader = rows.find((r) => !r.isSelf);
            return (
              <Card key={e ?? "all"} title={e ? ENGINE_LABEL[e] : "All engines"}>
                {self && leader && self.n >= MIN_N ? (
                  <p className="mb-3 text-sm text-foreground" data-testid="sov-headline">
                    <b>{leader.subjectName}</b> appears in {pct(leader.mentionRate)} of {e ? ENGINE_LABEL[e] : "engine"} answers; you&apos;re in {pct(self.mentionRate)} ({rangeText({ low: self.rangeLow ?? 0, high: self.rangeHigh ?? 0 })}).
                  </p>
                ) : null}
                <Table head={["Brand", "Mention rate", "Range", "Share of voice", "Avg position", ""]}>
                  {rows.map((r) => (
                    <tr key={r.subjectName} className={r.isSelf ? "bg-primary/5" : ""}>
                      <td className="px-2 py-2 font-medium">{r.subjectName}{r.isSelf ? " (you)" : ""}</td>
                      <td className="px-2 py-2 tabular-nums">{r.n < THIN_N ? "—" : pct(r.mentionRate)}</td>
                      <td className="px-2 py-2 tabular-nums text-muted-foreground">{r.n < THIN_N ? "not enough data" : rangeText({ low: r.rangeLow ?? 0, high: r.rangeHigh ?? 0 })}</td>
                      <td className="px-2 py-2 tabular-nums">{pct(r.sov)}</td>
                      <td className="px-2 py-2 tabular-nums">{r.avgPosition ? `#${r.avgPosition.toFixed(1)}` : <span className="text-muted-foreground">n/a</span>}</td>
                      <td className="w-40 px-2 py-2"><RangeBar value={r.mentionRate} low={r.rangeLow} high={r.rangeHigh} tone={r.isSelf ? "primary" : "rival"} muted={r.n < MIN_N} /></td>
                    </tr>
                  ))}
                </Table>
                {self ? <HonestLabel n={self.n} from={self.windowStart} to={self.windowEnd} engine={e ? ENGINE_LABEL[e] : null} note="share of voice counts each brand once per answer" /> : null}
              </Card>
            );
          })}
        </div>
      )}
    </Page>
  );
}
