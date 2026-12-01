import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { availableEngines } from "@/lib/visibility/engineService";
import { newSiteKey, newToken } from "@/lib/askai/crypto";
import { originFromHeaders, resolveWidgetAppUrl } from "@/lib/askai/appUrl";
import { cleanDomains } from "@/lib/askai/domains";
import { brandKnowledge } from "@/lib/askai/knowledge";
import { Page } from "@/app/components/visibility/ui";
import { WidgetSetup } from "@/app/components/visibility/WidgetSetup";

export const dynamic = "force-dynamic";

const ENGINE_NAME: Record<string, string> = { CHATGPT: "ChatGPT", PERPLEXITY: "Perplexity", GEMINI: "Gemini", CLAUDE: "Claude" };
const engineList = (ids: string[]) => {
  const names = ids.map((e) => ENGINE_NAME[e] ?? e);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] ?? "AI engine";
};

export default async function SetupPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const companyId = session.companyId;
  const available = await availableEngines();
  let site = await prisma.site.findFirst({ where: { companyId }, orderBy: { createdAt: "asc" } });
  if (!site) {
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, domain: true, website: true } });
    const cleaned = cleanDomains([company?.domain || company?.website || ""]);
    const domain = "domains" in cleaned ? cleaned.domains[0] : undefined;
    site = await prisma.site.create({
      data: { companyId, name: company?.name ?? "My site", domains: domain ? [domain] : [], siteKey: newSiteKey(), setupToken: newToken(), engines: available.length ? available : ["CHATGPT"], followUpEngines: available.length ? available.slice(0, 2) : ["CHATGPT"] },
    });
  }
  const footerQuestions = await prisma.prompt.findMany({ where: { companyId, isFooter: true, isActive: true }, select: { id: true, query: true }, take: 6 });
  const [appUrl, knowledge] = await Promise.all([resolveWidgetAppUrl(originFromHeaders(await headers())), brandKnowledge(companyId)]);
  return (
    <Page title="Ask AI · Widget setup" subtitle={`A footer row on your site: visitors see real ${engineList(available)} answers about you, keep chatting, and you get qualified leads with a summary of every chat.`}>
      <WidgetSetup site={JSON.parse(JSON.stringify(site))} appUrl={appUrl} brandName={knowledge.brandName} footerQuestions={footerQuestions} available={available} />
    </Page>
  );
}
