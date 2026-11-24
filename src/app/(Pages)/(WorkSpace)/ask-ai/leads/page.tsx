import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Badge, Card, Empty, Page, Table, fmtDate } from "@/app/components/visibility/ui";

export const dynamic = "force-dynamic";

export default async function AskAiLeads() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const leads = await prisma.lead.findMany({ where: { companyId: session.companyId, source: "ask_ai_widget" }, orderBy: [{ intentScore: "desc" }, { createdAt: "desc" }], take: 300 });
  return (
    <Page title="Ask AI · Leads" subtitle="Visitors who shared contact details in a form step. Same leads table as Calls, so you can follow up with Immortel AI calls." actions={<a className="text-sm hover:underline" href="/api/ask-ai/export?kind=leads">Export CSV</a>}>
      {!leads.length ? <Empty title="No leads yet">Leads appear when a visitor submits a contact form step in the widget.</Empty> : (
        <Card>
          <Table head={["Lead", "Score", "Stage", "Why", "Created", ""]}>
            {leads.map((l) => (
              <tr key={l.id}>
                <td className="px-2 py-2"><b>{l.name}</b><div className="text-xs text-muted-foreground">{[l.phone, l.email].filter(Boolean).join(" · ")}</div></td>
                <td className="px-2 py-2 tabular-nums">{l.intentScore}</td>
                <td className="px-2 py-2"><Badge tone={l.stage === "HOT" || l.stage === "QUALIFIED" ? "good" : "neutral"}>{l.stage}</Badge></td>
                <td className="max-w-[320px] px-2 py-2 text-xs text-muted-foreground">{Array.isArray(l.scoreReasons) ? (l.scoreReasons as string[]).join(" · ") : ""}</td>
                <td className="px-2 py-2 text-xs">{fmtDate(l.createdAt)}</td>
                <td className="px-2 py-2 text-xs">{l.askAiSessionId ? <Link className="hover:underline" href={`/ask-ai/conversations/${l.askAiSessionId}`}>Chat →</Link> : null}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </Page>
  );
}
