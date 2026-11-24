import { NextResponse, after } from "next/server";
import { verifyIncomingSecret } from "@/lib/visibility/engineService";
import { afterBatchDone, persistBatchResults } from "@/lib/visibility/runBatch";

export const maxDuration = 300;

/** Engine service → Immortel: a chunk of batch results (idempotent by answer key). */
export async function POST(request: Request) {
  if (!verifyIncomingSecret(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json();
  try {
    const res = await persistBatchResults(body);
    if (res.done) after(() => afterBatchDone(res.companyId, body.batchId).catch((e) => console.error("[visibility] afterBatchDone", e)));
    return NextResponse.json({ ok: true, completed: res.batch.completedCalls, failed: res.batch.failedCalls });
  } catch (e) {
    console.error("[visibility] engine-batch webhook", e);
    return NextResponse.json({ error: String(e) }, { status: 400 });
  }
}
