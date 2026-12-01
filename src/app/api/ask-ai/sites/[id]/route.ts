import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";
import { validateFormDefs, type FormDef } from "@/lib/askai/forms";
import { invalidateSite } from "@/lib/askai/site";
import { cleanDomains, hostCovered, normalizeDomain, type BlockedOrigin } from "@/lib/askai/domains";

const ENGINES = ["CHATGPT", "PERPLEXITY", "GEMINI", "CLAUDE"];

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  const site = await prisma.site.findFirst({ where: { id, companyId: auth.companyId } });
  if (!site) return bad("Not found", 404);
  return NextResponse.json({ site });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  const site = await prisma.site.findFirst({ where: { id, companyId: auth.companyId } });
  if (!site) return bad("Not found", 404);
  const b = await request.json();
  const data: Record<string, unknown> = {};
  const intIn = (v: unknown, lo: number, hi: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? v : undefined);
  if (typeof b.name === "string") data.name = b.name.slice(0, 255);
  // Domains: a full list, or "allow" (add one host, e.g. from the blocked list) / "dismissBlocked" (hide one).
  let domains: string[] | undefined;
  if (Array.isArray(b.domains)) {
    const r = cleanDomains(b.domains);
    if ("error" in r) return bad(r.error);
    domains = r.domains;
  }
  if (typeof b.allow === "string") {
    const r = cleanDomains([...(domains ?? site.domains), b.allow]);
    if ("error" in r) return bad(r.error);
    domains = r.domains;
  }
  if (domains) data.domains = domains;
  const blocked = (site.blockedOrigins as unknown as BlockedOrigin[]) ?? [];
  const dismiss = typeof b.dismissBlocked === "string" ? normalizeDomain(b.dismissBlocked) : null;
  if (domains || dismiss) {
    const kept = blocked.filter((o) => o.host !== dismiss && !hostCovered(o.host, domains ?? site.domains));
    if (kept.length !== blocked.length) data.blockedOrigins = kept as object[];
  }
  if (["DRAFT", "LIVE", "PAUSED"].includes(b.status)) data.status = b.status;
  if (Array.isArray(b.engines)) data.engines = b.engines.filter((e: string) => ENGINES.includes(e));
  if (Array.isArray(b.followUpEngines)) data.followUpEngines = b.followUpEngines.filter((e: string) => ENGINES.includes(e));
  for (const [k, lo, hi] of [["maxEnginesPerMsg", 1, 4], ["maxMsgsPerChat", 1, 30], ["maxChatsPerDay", 1, 50], ["cacheHours", 1, 168], ["dailyCallBudget", 0, 100000]] as const) {
    const v = intIn(b[k], lo, hi);
    if (v !== undefined) data[k] = v;
  }
  if (["off", "standard", "strict"].includes(b.topicGuard)) data.topicGuard = b.topicGuard;
  if (["DEFAULT_ON", "STRICT_REGIONS"].includes(b.consentMode)) data.consentMode = b.consentMode;
  if (Array.isArray(b.strictRegions)) data.strictRegions = b.strictRegions.map((r: string) => String(r).toUpperCase().slice(0, 2));
  if (typeof b.noticeText === "string") { data.noticeText = b.noticeText.slice(0, 500); data.noticeVersion = site.noticeVersion + 1; }
  if (typeof b.icpDescription === "string") data.icpDescription = b.icpDescription.slice(0, 1000);
  if (typeof b.tone === "string") data.tone = b.tone.slice(0, 200);
  if (Array.isArray(b.alertRecipients)) data.alertRecipients = b.alertRecipients.map(String).slice(0, 10);
  if (Array.isArray(b.qualification)) data.qualification = b.qualification.slice(0, 6);
  if (Array.isArray(b.ctas)) data.ctas = b.ctas.slice(0, 3);
  if (Array.isArray(b.forms)) {
    const err = validateFormDefs(b.forms as FormDef[]);
    if (err) return bad(err);
    data.forms = b.forms;
  }
  if (b.placement && typeof b.placement === "object") data.placement = b.placement;
  if (typeof b.acceptTheme === "number") {
    const versions = (site.themeVersions as Array<Record<string, unknown>>) ?? [];
    if (!versions[b.acceptTheme]) return bad("Unknown theme version");
    versions[b.acceptTheme] = { ...versions[b.acceptTheme], status: "accepted", ...(b.themeOverrides ?? {}) };
    data.themeVersions = versions;
    data.currentTheme = b.acceptTheme;
  }
  const updated = await prisma.site.update({ where: { id }, data });
  invalidateSite(updated.siteKey);
  return NextResponse.json({ site: updated });
}
