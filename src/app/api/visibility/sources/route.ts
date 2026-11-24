import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";
import { loadSourceMap } from "@/lib/sources/refresh";

const STATUSES = ["not_started", "contacted", "placed", "declined", "correction_requested"];

export async function GET(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const u = new URL(request.url);
  const rows = await loadSourceMap(auth.companyId, { engine: u.searchParams.get("engine") ?? undefined, kind: u.searchParams.get("kind") ?? undefined });
  return NextResponse.json({ rows });
}

/** Pitch list tracking: status and contact note (entered by the team; nothing is sent). */
export async function PATCH(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const b = await request.json();
  if (b.pitchStatus && !STATUSES.includes(b.pitchStatus)) return bad("Invalid status");
  const res = await prisma.companySource.updateMany({
    where: { companyId: auth.companyId, normalizedUrl: b.normalizedUrl },
    data: { ...(b.pitchStatus ? { pitchStatus: b.pitchStatus } : {}), ...(typeof b.contactNote === "string" ? { contactNote: b.contactNote.slice(0, 1000) } : {}) },
  });
  if (!res.count) return bad("Source not found", 404);
  return NextResponse.json({ ok: true });
}
