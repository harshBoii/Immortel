import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** Usernames: 3–64 characters of letters, digits and . _ @ + - (an email works). */
const USERNAME_RE = /^[a-z0-9._@+-]{3,64}$/;

/**
 * Disconnect Google. The customer must save a username and password in the same step,
 * so they always keep a way back in: they then log in with email or username + password.
 * If a password is already set, the current one is required to replace it.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const b = await request.json().catch(() => ({}));
  const userName = typeof b.userName === "string" ? b.userName.trim().toLowerCase() : "";
  const next = typeof b.newPassword === "string" ? b.newPassword : "";
  if (!USERNAME_RE.test(userName)) {
    return NextResponse.json(
      { error: "Usernames are 3–64 characters: letters, numbers and . _ @ + -" },
      { status: 400 }
    );
  }
  if (next.length < 8) return NextResponse.json({ error: "Use at least 8 characters for the password." }, { status: 400 });

  const company = await prisma.company.findUnique({
    where: { id: session.companyId },
    select: { password: true },
  });
  if (!company) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  if (company.password) {
    const ok = typeof b.currentPassword === "string" && (await bcrypt.compare(b.currentPassword, company.password));
    if (!ok) return NextResponse.json({ error: "Your current password is wrong." }, { status: 401 });
  }

  // Usernames and emails share one login box, so neither may belong to another account.
  const taken = await prisma.company.findFirst({
    where: { id: { not: session.companyId }, OR: [{ userName }, { email: userName }] },
    select: { id: true },
  });
  if (taken) return NextResponse.json({ error: "That username is taken. Try another." }, { status: 409 });

  await prisma.$transaction([
    prisma.company.update({
      where: { id: session.companyId },
      data: { userName, password: await bcrypt.hash(next, 10) },
    }),
    prisma.companyGoogleLogin.deleteMany({ where: { companyId: session.companyId } }),
  ]);
  return NextResponse.json({ ok: true, userName });
}
