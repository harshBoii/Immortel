import { NextResponse } from "next/server";
import { companyOr401 } from "@/lib/visibility/apiAuth";
import { generateFixesForCompany } from "@/lib/fixes/generate";
import { refreshCompanySources } from "@/lib/sources/refresh";

export const maxDuration = 120;

/** "Re-check evidence": refresh source classifications (so e.g. vendor pages aren't pitched), then rebuild fixes. */
export async function POST() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  await refreshCompanySources(auth.companyId).catch((e) => console.error("[fixes/generate] sources", e));
  const n = await generateFixesForCompany(auth.companyId);
  return NextResponse.json({ generated: n });
}
