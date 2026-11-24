import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401 } from "@/lib/visibility/apiAuth";

export async function GET(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const u = new URL(request.url);
  const status = u.searchParams.get("status");
  const type = u.searchParams.get("type");
  const fixes = await prisma.fix.findMany({
    where: {
      companyId: auth.companyId,
      ...(status === "open" ? { status: { in: ["DRAFT", "IN_REVIEW", "APPROVED"] } } : status ? { status } : {}),
      ...(type ? { type } : {}),
    },
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    include: { _count: { select: { evidence: true } } },
    take: 200,
  });
  return NextResponse.json({ fixes });
}
