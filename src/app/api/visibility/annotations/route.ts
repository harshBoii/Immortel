import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";

export async function POST(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const b = await request.json();
  const label = String(b.label ?? "").trim();
  if (!label) return bad("label required");
  const a = await prisma.annotation.create({ data: { companyId: auth.companyId, at: b.at ? new Date(b.at) : new Date(), kind: "NOTE", label: label.slice(0, 500) } });
  return NextResponse.json({ annotation: a });
}
