import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Page } from "@/app/components/visibility/ui";
import { CrawlerClient } from "@/app/components/visibility/CrawlerClient";
import { pickReadableAudit, presentAudit } from "@/lib/crawler/present";

export const dynamic = "force-dynamic";

export default async function CrawlerPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const [audits, company] = await Promise.all([
    prisma.crawlerAudit.findMany({ where: { companyId: session.companyId, status: { in: ["DONE", "RUNNING", "QUEUED", "FAILED"] } }, orderBy: { createdAt: "desc" }, take: 5, include: { pages: true } }),
    prisma.company.findUnique({ where: { id: session.companyId }, select: { website: true, domain: true } }),
  ]);
  // Show the newest check; if the site rate-limited every check in it, show the newest one that could read the
  // site instead (with a note), rather than a page of "inconclusive".
  const { shown, latest, fellBack } = pickReadableAudit(audits);
  const note = fellBack && shown && latest
    ? `Your latest check (${latest.createdAt.toLocaleString("en-IN")}) couldn't read most of the site — it rate-limited our checker. Showing the last check that could (${shown.createdAt.toLocaleString("en-IN")}).`
    : null;
  const initial = shown ? JSON.parse(JSON.stringify(presentAudit(shown))) : null;
  return (
    <Page title="AI crawler check" subtitle="What GPTBot, ClaudeBot and PerplexityBot can actually read on your site. Pages that only render with JavaScript look blank to most AI crawlers.">
      {note ? <p className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-foreground/80" role="note">{note}</p> : null}
      <CrawlerClient initial={initial} defaultDomain={company?.website || company?.domain || ""} />
    </Page>
  );
}
