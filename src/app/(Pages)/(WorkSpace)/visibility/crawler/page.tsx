import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Page } from "@/app/components/visibility/ui";
import { CrawlerClient } from "@/app/components/visibility/CrawlerClient";

export const dynamic = "force-dynamic";

export default async function CrawlerPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const [audit, company] = await Promise.all([
    prisma.crawlerAudit.findFirst({ where: { companyId: session.companyId }, orderBy: { createdAt: "desc" }, include: { pages: true } }),
    prisma.company.findUnique({ where: { id: session.companyId }, select: { website: true, domain: true } }),
  ]);
  const initial = audit ? JSON.parse(JSON.stringify(audit)) : null;
  return (
    <Page title="AI crawler check" subtitle="What GPTBot, ClaudeBot and PerplexityBot can actually read on your site. Pages that only render with JavaScript look blank to most AI crawlers.">
      <CrawlerClient initial={initial} defaultDomain={company?.website || company?.domain || ""} />
    </Page>
  );
}
