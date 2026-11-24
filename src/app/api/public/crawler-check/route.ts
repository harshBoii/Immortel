import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { headline, normalizeDomain, startAudit } from "@/lib/crawler/audit";
import { clientIpHash } from "@/lib/askai/publicGuard";
import { allow, dayKey } from "@/lib/askai/counters";
import { sendEmail, escapeHtml } from "@/lib/email/send";

/** Free public AI-crawler check (top of funnel). No login, rate-limited, 5 pages. */
export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const ip = clientIpHash(request);
  if (b.auditId && b.email) {
    const email = String(b.email).trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email" }, { status: 422 });
    const audit = await prisma.crawlerAudit.findFirst({ where: { id: b.auditId, kind: "FREE" }, include: { pages: true } });
    if (!audit) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await prisma.crawlerAudit.update({ where: { id: audit.id }, data: { email } });
    const h = headline(audit.pages);
    await sendEmail({
      to: email, subject: `AI crawler report for ${audit.domain}`,
      html: `<p>${h.failing} of ${h.checked} pages fail for GPTBot.${h.blockedBots.length ? ` Blocked bots: ${escapeHtml(h.blockedBots.join(", "))}.` : ""}</p><p><a href="${process.env.NEXT_PUBLIC_APP_URL ?? ""}/tools/ai-crawler-check?id=${audit.id}">See the full report</a></p>`,
    });
    return NextResponse.json({ ok: true });
  }
  const domain = normalizeDomain(String(b.domain ?? ""));
  if (!domain) return NextResponse.json({ error: "Enter a website, e.g. yourbrand.com" }, { status: 422 });
  if (!(await allow(`free-audit-ip:${ip}:${dayKey()}`, 5, 86400)) || !(await allow(`free-audit-domain:${domain}:${dayKey()}`, 3, 86400))) {
    return NextResponse.json({ error: "Daily limit reached for free checks. Try again tomorrow." }, { status: 429 });
  }
  const audit = await startAudit({ companyId: null, domain, kind: "FREE", ipHash: ip, scheme: String(b.domain).startsWith("http://") ? "http" : "https" });
  return NextResponse.json({ auditId: audit.id, status: audit.status });
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const audit = await prisma.crawlerAudit.findFirst({ where: { id, kind: "FREE" }, include: { pages: { orderBy: { url: "asc" } } } });
  if (!audit) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const unlocked = Boolean(audit.email);
  const pages = audit.pages.map((p) => ({ ...p, rawExcerpt: unlocked ? p.rawExcerpt : p.rawExcerpt?.slice(0, 600), renderedExcerpt: unlocked ? p.renderedExcerpt : p.renderedExcerpt?.slice(0, 600) }));
  return NextResponse.json({ audit: { id: audit.id, domain: audit.domain, status: audit.status, error: audit.error, siteIssues: audit.siteIssues, createdAt: audit.createdAt }, headline: audit.status === "DONE" ? headline(audit.pages) : null, pages: unlocked ? pages : pages.filter((p) => p.bot === "GPTBot"), unlocked });
}
