import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { availableEngines } from "@/lib/visibility/engineService";
import { newSiteKey, newToken } from "@/lib/askai/crypto";
import { Page } from "@/app/components/visibility/ui";
import { WidgetSetup } from "@/app/components/visibility/WidgetSetup";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const companyId = session.companyId;
  const available = await availableEngines();
  let site = await prisma.site.findFirst({ where: { companyId }, orderBy: { createdAt: "asc" } });
  if (!site) {
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, domain: true, website: true } });
    const domain = (company?.domain || company?.website || "").replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
    site = await prisma.site.create({
      data: { companyId, name: company?.name ?? "My site", domains: domain ? [domain] : [], siteKey: newSiteKey(), setupToken: newToken(), engines: available.length ? available : ["CHATGPT"], followUpEngines: available.length ? available.slice(0, 2) : ["CHATGPT"] },
    });
  }
  const footerQuestions = await prisma.prompt.findMany({ where: { companyId, isFooter: true, isActive: true }, select: { id: true, query: true }, take: 6 });
  const appUrl = (process.env.NEXT_PUBLIC_APP_PRODUCTION_URL || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
  return (
    <Page title="Ask AI · Widget setup" subtitle="A footer row on your site: visitors see real ChatGPT / Perplexity / Gemini answers about you, keep chatting, and you get qualified leads with a summary of every chat.">
      <WidgetSetup site={JSON.parse(JSON.stringify(site))} appUrl={appUrl} footerQuestions={footerQuestions} available={available} />
    </Page>
  );
}
