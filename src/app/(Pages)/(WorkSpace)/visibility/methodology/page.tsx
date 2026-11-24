import { prisma } from "@/lib/prisma";
import { getEngineStatus } from "@/lib/visibility/engineService";
import { FORMULA_VERSION, MIN_N, MIN_RANKED_FOR_POSITION, THIN_N, WINDOW_DAYS, Z_90 } from "@/lib/visibility/metrics";
import { DEFAULT_SAMPLES } from "@/lib/visibility/runBatch";
import { Card, Page, Table } from "@/app/components/visibility/ui";

export const dynamic = "force-dynamic";

/** Generated from the same configuration the scores use (engines.yaml via the engine service + metrics.ts). */
export default async function MethodologyPage() {
  const [engines, changes] = await Promise.all([getEngineStatus().catch(() => []), prisma.methodChange.findMany({ orderBy: { formulaVersion: "asc" } })]);
  return (
    <Page title="Methodology" subtitle={`How every number is produced. Formula version ${FORMULA_VERSION}.`}>
      <div className="space-y-4 text-sm leading-relaxed">
        <Card title="Engines">
          <Table head={["Engine", "Model", "Web search", "Status"]}>
            {engines.map((e) => <tr key={e.engine}><td className="px-2 py-2">{e.label}</td><td className="px-2 py-2 font-mono text-xs">{e.model}</td><td className="px-2 py-2">{e.webSearch ? "on" : "off"}</td><td className="px-2 py-2">{e.available ? "active" : "not configured"}</td></tr>)}
          </Table>
          <p className="mt-2 text-xs text-muted-foreground">Answers come from each engine&apos;s official API with web search enabled, asked as a plain question with no system prompt, location hint India. API answers can differ from what the consumer apps (chatgpt.com, perplexity.ai…) show to a logged-in user.</p>
        </Card>
        <Card title="Sampling">
          <p>Every active prompt is asked to every engine <b>{DEFAULT_SAMPLES} times</b> per weekly run. Metrics use a rolling <b>{WINDOW_DAYS}-day</b> window of scheduled runs. Answers fetched live for the Ask AI widget and visitors&apos; follow-up questions are stored separately and never counted in these metrics.</p>
        </Card>
        <Card title="Definitions">
          <ul className="list-disc space-y-1 pl-5">
            <li><b>Mention rate</b>: answers that name the brand ÷ all answers in scope. Names and aliases are matched exactly (whole words), so recalculating gives identical results.</li>
            <li><b>Share of voice</b>: the brand&apos;s mentioned answers ÷ the sum of mentioned answers for the brand and its fixed competitor list (each brand counted once per answer).</li>
            <li><b>Your site cited</b>: answers citing at least one URL on your domain ÷ answers. Each answer counts once.</li>
            <li><b>Average position</b>: mean rank when an answer gives a numbered or bulleted list; shown only with ≥ {MIN_RANKED_FOR_POSITION} ranked mentions.</li>
            <li><b>Consistency</b>: for each prompt × engine × run, the share of the {DEFAULT_SAMPLES} samples that agree on whether the brand is named.</li>
            <li><b>Range</b>: 90% Wilson score interval (z = {Z_90}) on every rate.</li>
          </ul>
        </Card>
        <Card title="When numbers are shown">
          <p>Rates are shown from <b>n ≥ {MIN_N}</b> answers. Between {THIN_N} and {MIN_N - 1} answers they&apos;re greyed out and labelled &quot;thin data&quot;. Below {THIN_N} we show &quot;Not enough data yet&quot; and never a number. Changes are called out only when ranges don&apos;t overlap. Trend annotations show timing, not cause.</p>
        </Card>
        <Card title="Limitations">
          <ul className="list-disc space-y-1 pl-5">
            <li>Google AI Overviews has no official API and is not tracked.</li>
            <li>The crawler check uses each bot&apos;s user agent from Immortel&apos;s servers; CDNs that verify bots by IP may treat real bots differently.</li>
            <li>Wrong-fact detection only checks facts you confirm; claims it can&apos;t verify are labelled &quot;unverifiable&quot;, never &quot;wrong&quot;.</li>
            <li>Data before formula v1 (the legacy GEO radar) used a different, simulated method and is kept separate.</li>
          </ul>
        </Card>
        <Card title="Change log">
          <ul className="space-y-1">{changes.map((c) => <li key={c.id}><b>v{c.formulaVersion}</b> · {c.at.toLocaleDateString("en-IN")} — {c.note}</li>)}</ul>
        </Card>
      </div>
    </Page>
  );
}
