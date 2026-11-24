import { NextResponse } from "next/server";
import { companyOr401 } from "@/lib/visibility/apiAuth";
import { generateFixesForCompany } from "@/lib/fixes/generate";

export const maxDuration = 120;

export async function POST() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const n = await generateFixesForCompany(auth.companyId);
  return NextResponse.json({ generated: n });
}
