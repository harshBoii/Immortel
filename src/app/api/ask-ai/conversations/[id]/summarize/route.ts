import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad, errorMessage } from "@/lib/visibility/apiAuth";
import { summarizeSession } from "@/lib/askai/summaries";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  const s = await prisma.askAiSession.findFirst({ where: { id, companyId: auth.companyId }, select: { id: true } });
  if (!s) return bad("Not found", 404);
  try {
    return NextResponse.json({ session: await summarizeSession(id) });
  } catch (e) {
    return bad(errorMessage(e));
  }
}
