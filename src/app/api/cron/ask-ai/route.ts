import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron/auth";
import { prisma } from "@/lib/prisma";
import { buildDigest, summarizeIdleSessions } from "@/lib/askai/summaries";
import { sendEmail, escapeHtml } from "@/lib/email/send";

export const maxDuration = 300;

/** Every ~15 min: summarise idle chats. Once a day (?digest=1): build digests and email them. */
async function handle(request: Request) {
  if (!(await cronAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const summaries = await summarizeIdleSessions(50);
  let digests = 0;
  if (new URL(request.url).searchParams.get("digest") === "1") {
    const sites = await prisma.site.findMany({ where: { status: "LIVE" }, include: { company: { select: { email: true } } } });
    for (const site of sites) {
      const d = await buildDigest(site.id, 7).catch(() => null);
      if (!d) continue;
      digests++;
      const to = site.alertRecipients.length ? site.alertRecipients : site.company.email ? [site.company.email] : [];
      if (to.length) await sendEmail({ to, subject: `Ask AI this week: ${d.chats} chats, ${d.hotLeads} hot leads`, html: `<p>${escapeHtml(d.text)}</p>` });
    }
  }
  return NextResponse.json({ summaries, digests });
}

// QStash schedules call with POST; Vercel Cron / manual calls use GET.
export const GET = handle;
export const POST = handle;
