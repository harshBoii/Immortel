import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";
import { decryptJson } from "@/lib/askai/crypto";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  const s = await prisma.askAiSession.findFirst({
    where: { id, companyId: auth.companyId },
    include: { messages: { orderBy: { createdAt: "asc" } }, forms: { orderBy: { shownAt: "asc" } }, consents: true },
  });
  if (!s) return bad("Not found", 404);
  const lead = s.leadId ? await prisma.lead.findUnique({ where: { id: s.leadId }, select: { id: true, name: true, phone: true, email: true, stage: true, intentScore: true } }) : null;
  const forms = s.forms.map((f) => ({ ...f, values: f.valuesEnc ? decryptJson(f.valuesEnc) : null, valuesEnc: undefined }));
  return NextResponse.json({ session: { ...s, forms }, lead });
}

/** Delete a chat (and the Ask AI lead it created) on a visitor's request. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  const s = await prisma.askAiSession.findFirst({ where: { id, companyId: auth.companyId } });
  if (!s) return bad("Not found", 404);
  await prisma.$transaction([
    prisma.lead.deleteMany({ where: { askAiSessionId: s.id, source: "ask_ai_widget" } }),
    prisma.askAiSession.delete({ where: { id: s.id } }),
  ]);
  return NextResponse.json({ ok: true });
}
