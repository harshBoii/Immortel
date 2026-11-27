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
      // Correcting a suggestion before it's confirmed edits it in place. Changing a confirmed value goes through
      // POST /facts instead, which keeps the old value as history (so engines quoting it are flagged outdated).
      ...(!f.confirmed && typeof b.value === "string" && b.value.trim() ? { value: b.value.trim().slice(0, 500), origin: "USER" } : {}),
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
