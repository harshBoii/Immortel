import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { setAuthCookie } from "@/lib/auth";
import { readResetToken, verifyResetToken } from "@/lib/password-reset";

const INVALID = { error: "This reset link has expired or was already used. Ask for a new one." };

/** GET: is this token still usable? POST: set the new password and sign the user in. */
async function check(token: unknown) {
  const parsed = typeof token === "string" ? readResetToken(token) : null;
  if (!parsed) return null;
  const company = await prisma.company.findUnique({
    where: { id: parsed.companyId },
    select: { id: true, email: true, password: true },
  });
  if (!company || !verifyResetToken(parsed, company.password)) return null;
  return company;
}

export async function GET(request: Request) {
  const company = await check(new URL(request.url).searchParams.get("token"));
  if (!company) return NextResponse.json(INVALID, { status: 400 });
  return NextResponse.json({ ok: true, email: company.email });
}

export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const next = typeof b.newPassword === "string" ? b.newPassword : "";
  if (next.length < 8) return NextResponse.json({ error: "Use at least 8 characters." }, { status: 400 });

  const company = await check(b.token);
  if (!company) return NextResponse.json(INVALID, { status: 400 });

  await prisma.company.update({ where: { id: company.id }, data: { password: await bcrypt.hash(next, 10) } });
  await setAuthCookie(company.id);
  return NextResponse.json({ ok: true });
}
