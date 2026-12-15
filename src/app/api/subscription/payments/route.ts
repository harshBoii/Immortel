import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { listPaymentHistory } from "@/lib/subscription/dodo-checkout";

/** Payment history for the signed-in workspace, straight from Dodo. */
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
    return NextResponse.json({ success: true, payments: [] });
  }

  try {
    const payments = await listPaymentHistory(company.email);
    return NextResponse.json({ success: true, payments });
  } catch (err) {
    console.error("[subscription/payments]", err);
    return NextResponse.json(
      { error: "Could not load payment history right now." },
      { status: 502 }
    );
  }
}
