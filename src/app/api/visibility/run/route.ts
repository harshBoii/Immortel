import { NextResponse } from "next/server";
import { companyOr401, bad, errorMessage } from "@/lib/visibility/apiAuth";
import { startRunBatch } from "@/lib/visibility/runBatch";
import { requireLimit } from "@/lib/subscription/check-limit";
import { incrementUsage } from "@/lib/subscription/increment-usage";

/** "Run now": a manual measurement batch (counts as one radar scan against the plan). */
export async function POST(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => ({}));
  try {
    await requireLimit(auth.companyId, "radarScans");
  } catch (e) {
    return bad(errorMessage(e), 402);
  }
  try {
    const res = await startRunBatch(auth.companyId, { trigger: "MANUAL", engines: body.engines, samples: body.samples, promptIds: body.promptIds });
    if (!res.alreadyRunning) await incrementUsage(auth.companyId, "radarScans");
    return NextResponse.json({ batchId: res.batch.id, alreadyRunning: res.alreadyRunning, plannedCalls: res.batch.plannedCalls });
  } catch (e) {
    return bad(errorMessage(e));
  }
}
