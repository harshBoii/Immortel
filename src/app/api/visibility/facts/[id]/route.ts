import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  const b = await request.json();
  const f = await prisma.brandFact.findFirst({ where: { id, companyId: auth.companyId } });
  if (!f) return bad("Not found", 404);
  const fact = await prisma.brandFact.update({
    where: { id },
    data: {
      ...(typeof b.confirmed === "boolean" ? { confirmed: b.confirmed } : {}),
      ...(["URGENT", "HIGH", "NORMAL"].includes(b.severity) ? { severity: b.severity } : {}),
      ...(typeof b.label === "string" ? { label: b.label.slice(0, 255) } : {}),
    },
  });
  return NextResponse.json({ fact });
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  await prisma.brandFact.deleteMany({ where: { id, companyId: auth.companyId } });
  return NextResponse.json({ ok: true });
}
