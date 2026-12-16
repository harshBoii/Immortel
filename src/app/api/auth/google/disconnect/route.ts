import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** Disconnect Google. Refused when it's the only way into the account (no password set). */
export async function POST() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const company = await prisma.company.findUnique({ where: { id: session.companyId }, select: { password: true } });
  if (!company?.password) {
    return NextResponse.json({ error: "Set a password first. Google is currently the only way to sign in to this account." }, { status: 409 });
  }
  await prisma.companyGoogleLogin.deleteMany({ where: { companyId: session.companyId } });
  return NextResponse.json({ ok: true });
}
