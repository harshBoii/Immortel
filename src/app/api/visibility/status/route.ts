import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401 } from "@/lib/visibility/apiAuth";

export async function GET() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const batch = await prisma.runBatch.findFirst({ where: { companyId: auth.companyId }, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ batch });
}
