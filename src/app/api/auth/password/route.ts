import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** Set a password (accounts made with Google have none) or change it (current password required). */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const next = typeof b.newPassword === "string" ? b.newPassword : "";
  if (next.length < 8) return NextResponse.json({ error: "Use at least 8 characters." }, { status: 400 });

  const company = await prisma.company.findUnique({ where: { id: session.companyId }, select: { password: true } });
  if (!company) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  if (company.password) {
    const ok = typeof b.currentPassword === "string" && (await bcrypt.compare(b.currentPassword, company.password));
    if (!ok) return NextResponse.json({ error: "Your current password is wrong." }, { status: 401 });
  }
  await prisma.company.update({ where: { id: session.companyId }, data: { password: await bcrypt.hash(next, 10) } });
  return NextResponse.json({ ok: true });
}
