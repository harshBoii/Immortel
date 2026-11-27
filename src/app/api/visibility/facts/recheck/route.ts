import { NextResponse } from "next/server";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";
import { recheckAnswers } from "@/lib/visibility/recheck";

export const maxDuration = 300;

/** Re-check the last 28 days of answers against the current brand facts, then refresh the fix queue. */
export async function POST() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  try {
    return NextResponse.json(await recheckAnswers(auth.companyId));
  } catch (e) {
    console.error("[facts/recheck]", e);
    return bad("Couldn't finish re-checking answers. Please try again in a minute.", 502);
  }
}
