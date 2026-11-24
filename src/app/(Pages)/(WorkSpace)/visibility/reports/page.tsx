import { Card, LinkButton, Page } from "@/app/components/visibility/ui";

export default function ReportsPage() {
  const exports = [
    ["Prompts (with sets and versions)", "/api/visibility/prompts/export"],
    ["Source map", "/api/visibility/sources/export"],
    ["Pitch list", "/api/visibility/sources/export?pitch=1"],
    ["Ask AI leads", "/api/ask-ai/export?kind=leads"],
    ["Ask AI chats (summaries)", "/api/ask-ai/export?kind=chats"],
  ];
  return (
    <Page title="Reports" subtitle="Exports carry the same numbers and labels as the dashboard. A weekly digest email goes out after each run.">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {exports.map(([label, href]) => (
          <Card key={href}><div className="flex items-center justify-between gap-3"><span className="text-sm">{label}</span><a className="text-sm font-medium underline-offset-2 hover:underline" href={href}>Download CSV</a></div></Card>
        ))}
        <Card><div className="flex items-center justify-between gap-3"><span className="text-sm">Intelligence Report (PDF, legacy method)</span><LinkButton href="/geo/report">Open</LinkButton></div></Card>
      </div>
    </Page>
  );
}
