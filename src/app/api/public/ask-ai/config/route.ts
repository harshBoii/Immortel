import { prisma } from "@/lib/prisma";
import { json, preflight, publicSite, siteForms, DEFAULT_NOTICE } from "@/lib/askai/site";
import { brandKnowledge } from "@/lib/askai/knowledge";
import { ENGINE_LABEL, type Engine } from "@/lib/visibility/metrics";

export const OPTIONS = preflight;

const DEFAULT_THEME = { fontFamily: "inherit", text: "#141413", background: "#ffffff", muted: "#5a5f66", accent: "#141413", border: "#d9dce0", radius: 10, scheme: "auto" };

export async function GET(request: Request) {
  const r = await publicSite(request, new URL(request.url).searchParams.get("key"));
  if (r.error) return r.error;
  const site = r.site;
  const [k, questions] = await Promise.all([
    brandKnowledge(site.companyId),
    prisma.prompt.findMany({ where: { companyId: site.companyId, isFooter: true, isActive: true }, orderBy: [{ footerOrder: "asc" }, { createdAt: "asc" }], take: 6, select: { id: true, query: true } }),
  ]);
  const versions = (site.themeVersions as Array<Record<string, unknown>>) ?? [];
  const accepted = versions[site.currentTheme]?.status === "accepted" ? versions[site.currentTheme] : null;
  const ctas = ((site.ctas as Array<{ formId: string; label: string }>) ?? []).length
    ? (site.ctas as Array<{ formId: string; label: string }>)
    : [{ formId: "pricing", label: "Get pricing" }, { formId: "contact", label: "Talk to the team" }];
  return json(request, {
    siteId: site.id, brandName: k.brandName, status: site.status,
    engines: site.engines.map((e) => ({ engine: e, label: ENGINE_LABEL[e as Engine] })),
    followUpEngines: (site.followUpEngines.length ? site.followUpEngines : site.engines).map((e) => ({ engine: e, label: ENGINE_LABEL[e as Engine] })),
    questions: questions.map((q) => ({ id: q.id, text: q.query })),
    theme: { ...DEFAULT_THEME, ...(accepted ?? {}) },
    placement: site.placement,
    notice: { version: site.noticeVersion, text: (site.noticeText || DEFAULT_NOTICE).replace("{brand}", k.brandName) },
    consentMode: site.consentMode,
    forms: siteForms(site, k.brandName), ctas,
    limits: { maxMsgsPerChat: site.maxMsgsPerChat, maxEnginesPerMsg: site.maxEnginesPerMsg },
  }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
}
