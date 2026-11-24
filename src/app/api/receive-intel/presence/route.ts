import { NextResponse } from "next/server";
import { verifyIncomingSecret } from "@/lib/visibility/engineService";
import { savePresenceResults } from "@/lib/sources/refresh";

export async function POST(request: Request) {
  if (!verifyIncomingSecret(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json()) as { jobId: string; results: Parameters<typeof savePresenceResults>[1] };
  if (!body.jobId) return NextResponse.json({ error: "Missing jobId" }, { status: 400 });
  await savePresenceResults(body.jobId, body.results ?? []);
  return NextResponse.json({ ok: true, saved: body.results?.length ?? 0 });
}
