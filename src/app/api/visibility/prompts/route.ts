import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";

const SET_KINDS = ["BRAND", "CATEGORY", "COMPARISON", "LOCAL", "COMPETITOR", "CUSTOM"];

export async function GET() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const [prompts, sets] = await Promise.all([
    prisma.prompt.findMany({
      where: { companyId: auth.companyId },
      orderBy: [{ isFooter: "desc" }, { createdAt: "asc" }],
      select: { id: true, query: true, isActive: true, isFooter: true, footerOrder: true, currentVersion: true, source: true, promptSetId: true, promptSet: { select: { name: true } }, revenue: { select: { estimatedRevenue: true } } },
    }),
    prisma.promptSet.findMany({ where: { companyId: auth.companyId }, orderBy: { name: "asc" } }),
  ]);
  return NextResponse.json({ prompts, sets });
}

async function ensureSet(companyId: string, name?: string | null) {
  if (!name) return null;
  const kind = SET_KINDS.includes(name.toUpperCase()) ? name.toUpperCase() : "CUSTOM";
  const s = await prisma.promptSet.upsert({
    where: { companyId_name: { companyId, name } }, create: { companyId, name, kind }, update: {},
  });
  return s.id;
}

export async function POST(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const body = await request.json();
  const text = String(body.query ?? "").trim();
  if (text.length < 5 || text.length > 300) return bad("A prompt must be 5–300 characters");
  const promptSetId = await ensureSet(auth.companyId, body.set);
  const p = await prisma.prompt.create({
    data: {
      companyId: auth.companyId, query: text, promptSetId, isFooter: Boolean(body.isFooter),
      source: body.source === "SUGGESTED" ? "SUGGESTED" : "MANUAL",
      reason: typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 500) : undefined,
      versions: { create: { version: 1, text } },
    },
  });
  return NextResponse.json({ prompt: p });
}

/** Edit = new version (history keeps the old one). Toggle active/footer, move set. */
export async function PATCH(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const body = await request.json();
  const p = await prisma.prompt.findFirst({ where: { id: body.id, companyId: auth.companyId } });
  if (!p) return bad("Prompt not found", 404);
  const data: Record<string, unknown> = {};
  if (typeof body.isActive === "boolean") data.isActive = body.isActive;
  if (typeof body.isFooter === "boolean") data.isFooter = body.isFooter;
  if (body.footerOrder !== undefined) data.footerOrder = body.footerOrder;
  if (body.set !== undefined) data.promptSetId = await ensureSet(auth.companyId, body.set);
  if (typeof body.query === "string" && body.query.trim() && body.query.trim() !== p.query) {
    const text = body.query.trim();
    if (text.length > 300) return bad("Too long");
    const version = p.currentVersion + 1;
    await prisma.promptVersion.create({ data: { promptId: p.id, version, text } });
    data.query = text;
    data.currentVersion = version;
  }
  const updated = await prisma.prompt.update({ where: { id: p.id }, data });
  return NextResponse.json({ prompt: updated });
}
