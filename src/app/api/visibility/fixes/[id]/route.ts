import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad, errorMessage } from "@/lib/visibility/apiAuth";
import { draftContent, publishFix, resolveTarget, rollbackFix, transitionFix } from "@/lib/fixes/publish";
import type { FixStatus } from "@/lib/fixes/priority";

export const maxDuration = 120;

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  const fix = await prisma.fix.findFirst({
    where: { id, companyId: auth.companyId },
    include: { evidence: true, events: { orderBy: { at: "desc" } } },
  });
  if (!fix) return bad("Not found", 404);
  // Where "publish" will actually go, so the UI can say it plainly.
  const publishTo = await resolveTarget(auth.companyId, fix.type, fix.publishTarget);
  return NextResponse.json({ fix, publishTo });
}

const ACTIONS: Record<string, FixStatus> = { submit: "IN_REVIEW", approve: "APPROVED", back_to_draft: "DRAFT", dismiss: "DISMISSED", reopen: "DRAFT" };

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  const b = await request.json();
  const actor = String(b.actor || "owner").slice(0, 255);
  try {
    if (b.action === "draft") return NextResponse.json({ draft: await draftContent(id, auth.companyId) });
    if (b.action === "edit") {
      const fix = await prisma.fix.findFirst({ where: { id, companyId: auth.companyId } });
      if (!fix) return bad("Not found", 404);
      if (!["DRAFT", "IN_REVIEW"].includes(fix.status)) return bad("Only draft or in-review fixes can be edited");
      const payload = { ...(fix.payload as object), ...(b.payload ?? {}) };
      await prisma.fix.update({ where: { id }, data: { payload, ...(typeof b.targetUrl === "string" ? { targetUrl: b.targetUrl } : {}) } });
      await prisma.fixEvent.create({ data: { fixId: id, actor, fromStatus: fix.status, toStatus: fix.status, note: "Edited", diff: { before: fix.payload as object, after: payload } } });
      return NextResponse.json({ ok: true });
    }
    if (b.action === "publish") return NextResponse.json(await publishFix(id, auth.companyId, actor));
    if (b.action === "rollback") return NextResponse.json({ fix: await rollbackFix(id, auth.companyId, actor) });
    const to = ACTIONS[b.action];
    if (!to) return bad("Unknown action");
    return NextResponse.json({ fix: await transitionFix(id, auth.companyId, to, actor, b.note) });
  } catch (e) {
    return bad(errorMessage(e));
  }
}
