import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { googleConfigured } from "@/lib/google-oauth";

/** Is Google connected to the signed-in workspace, and can they disconnect it safely? */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const [link, company] = await Promise.all([
    prisma.companyGoogleLogin.findUnique({ where: { companyId: session.companyId } }),
    prisma.company.findUnique({ where: { id: session.companyId }, select: { email: true, userName: true, password: true } }),
  ]);
  return NextResponse.json({
    available: googleConfigured(),
    accountEmail: company?.email ?? null,
    userName: company?.userName ?? null,
    hasPassword: Boolean(company?.password),
    google: link ? { email: link.googleEmail, connectedAt: link.connectedAt.toISOString(), lastUsedAt: link.lastUsedAt?.toISOString() ?? null } : null,
  });
}
