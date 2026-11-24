import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad, errorMessage } from "@/lib/visibility/apiAuth";
import { buildDigest, summarizeIdleSessions } from "@/lib/askai/summaries";

export const maxDuration = 300;

export async function POST(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const b = await request.json().catch(() => ({}));
  const site = await prisma.site.findFirst({ where: { companyId: auth.companyId, ...(b.siteId ? { id: b.siteId } : {}) } });
  if (!site) return bad("No Ask AI site yet", 404);
  try {
    await summarizeIdleSessions(50);
    return NextResponse.json({ digest: await buildDigest(site.id, b.days ?? 7) });
  } catch (e) {
    return bad(errorMessage(e));
  }
}
