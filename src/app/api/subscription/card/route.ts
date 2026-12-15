import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { syncCardFromDodo } from "@/lib/subscription/sync-card";

/**
 * The workspace's saved card, read from Dodo. Also activates the workspace if Dodo
 * has the card but our webhook never arrived.
 */
export async function GET() {
  const session = await getSession();
  if (!session?.companyId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const company = await prisma.company.findUnique({
    where: { id: session.companyId },
    select: { email: true },
  });
  if (!company?.email) {
    return NextResponse.json({ success: true, cardSaved: false, card: null, activated: false });
  }
  try {
    const status = await syncCardFromDodo(session.companyId, company.email);
    return NextResponse.json({ success: true, ...status });
  } catch (err) {
    console.error("[subscription/card]", err);
    return NextResponse.json({ error: "Could not check your saved card right now." }, { status: 502 });
  }
}
