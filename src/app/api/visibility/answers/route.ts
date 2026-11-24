import { NextResponse } from "next/server";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";
import { answerSamples } from "@/lib/visibility/queries";

export async function GET(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const u = new URL(request.url);
  const promptId = u.searchParams.get("promptId");
  if (!promptId) return bad("promptId required");
  const samples = await answerSamples(auth.companyId, promptId, u.searchParams.get("engine") ?? undefined, u.searchParams.get("origin") ?? "SCHEDULED");
  return NextResponse.json({ samples });
}
