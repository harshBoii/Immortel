import { NextResponse } from "next/server";
import { verifyIncomingSecret } from "@/lib/visibility/engineService";
import { persistAuditResult } from "@/lib/crawler/audit";

export const maxDuration = 120;

export async function POST(request: Request) {
  if (!verifyIncomingSecret(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const audit = await persistAuditResult(await request.json());
    return NextResponse.json({ ok: true, status: audit.status });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 400 });
  }
}
