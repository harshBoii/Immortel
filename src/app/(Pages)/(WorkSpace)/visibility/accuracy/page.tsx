import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { accuracy } from "@/lib/visibility/queries";
import { WINDOW_DAYS } from "@/lib/visibility/metrics";
import { Badge, Card, Empty, LinkButton, Page, Table } from "@/app/components/visibility/ui";

export const dynamic = "force-dynamic";
const LABEL: Record<string, string> = { CHATGPT: "ChatGPT", PERPLEXITY: "Perplexity", GEMINI: "Gemini", CLAUDE: "Claude" };

export default async function AccuracyPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const a = await accuracy(session.companyId);
  const current = a.facts.filter((f) => !f.validTo && f.confirmed);
  const rows = current.map((f) => {
    const claims = a.claims.filter((c) => c.factKey === f.key);
    const wrong = claims.filter((c) => c.verdict === "CONTRADICTS" || c.verdict === "OUTDATED");
    const byValue = new Map<string, typeof wrong>();
    for (const w of wrong) byValue.set(w.statedValue, [...(byValue.get(w.statedValue) ?? []), w]);
    return { f, claims, wrong, byValue };
  }).sort((x, y) => (y.wrong.length ? 1 : 0) - (x.wrong.length ? 1 : 0) || (x.f.severity === "URGENT" ? -1 : 1));
  const urgent = rows.filter((r) => r.wrong.length && r.f.severity === "URGENT").length;
  const unverifiable = a.claims.filter((c) => c.verdict === "UNVERIFIABLE").length;
  return (
    <Page title="Accuracy" subtitle={`What engines get wrong about you, checked against your confirmed Brand facts (last ${WINDOW_DAYS} days). "Unverifiable" is never shown as wrong.`} actions={<LinkButton href="/visibility/facts">Edit brand facts</LinkButton>}>
      {!current.length ? <Empty title="Add your brand facts first" action={<LinkButton href="/visibility/facts" primary>Add brand facts</LinkButton>}>Wrong-fact detection compares every answer with facts you confirm (price, plans, features…).</Empty> : (
        <div className="space-y-4">
          <p className="text-sm"><Badge tone={urgent ? "bad" : "good"}>{urgent} urgent</Badge> <Badge>{rows.filter((r) => r.wrong.length).length} facts with wrong answers</Badge> <Badge>{unverifiable} unverifiable claims</Badge></p>
          <Card>
            <Table head={["Fact", "True value", "Engines say", "How often", "Likely origin", ""]}>
              {rows.map(({ f, claims, wrong, byValue }) => wrong.length ? [...byValue.entries()].map(([value, list]) => {
                const origin = list.find((l) => l.likelySourceUrl)?.likelySourceUrl;
                return (
                  <tr key={`${f.id}-${value}`} data-testid="accuracy-row">
                    <td className="px-2 py-2 font-medium">{f.label} {f.severity === "URGENT" ? <Badge tone="bad">urgent</Badge> : null}</td>
                    <td className="px-2 py-2">{f.value}</td>
                    <td className="px-2 py-2">“{value}” <Badge tone="bad">{list[0].verdict.toLowerCase()}</Badge><div className="text-[11px] text-muted-foreground">{[...new Set(list.map((l) => LABEL[l.execution.engine ?? ""] ?? l.execution.engine))].join(", ")}</div></td>
                    <td className="px-2 py-2 tabular-nums">{list.length}/{claims.length}</td>
                    <td className="px-2 py-2 text-xs">{origin ? <a className="hover:underline" href={origin} target="_blank" rel="noreferrer">{new URL(origin).hostname}</a> : "unknown"}</td>
                    <td className="px-2 py-2 text-xs"><Link className="hover:underline" href="/visibility/fixes">Fix →</Link></td>
                  </tr>
                );
              }) : (
                <tr key={f.id}><td className="px-2 py-2 font-medium">{f.label}</td><td className="px-2 py-2">{f.value}</td><td className="px-2 py-2 text-muted-foreground" colSpan={4}>{claims.length ? <><Badge tone="good">correct</Badge> in {claims.length} answer{claims.length === 1 ? " that mentions" : "s that mention"} it</> : "Not mentioned in answers yet"}</td></tr>
              ))}
            </Table>
          </Card>
          {a.visitorBeliefs.length ? (
            <Card title="Corrections shown to visitors in Ask AI">
              <ul className="space-y-1 text-sm">{a.visitorBeliefs.slice(0, 10).map((v, i) => <li key={i}><Link href={`/ask-ai/conversations/${v.sessionId}`} className="hover:underline">{v.text}</Link> <span className="text-xs text-muted-foreground">{v.createdAt.toLocaleDateString("en-IN")}</span></li>)}</ul>
            </Card>
          ) : null}
        </div>
      )}
    </Page>
  );
}
