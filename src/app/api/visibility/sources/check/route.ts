import { NextResponse } from "next/server";
import { companyOr401, bad, errorMessage } from "@/lib/visibility/apiAuth";
import { queuePresenceCheck, refreshCompanySources } from "@/lib/sources/refresh";

export const maxDuration = 300;

/** Refresh the source map now (classify + presence check, synchronously for up to 30 URLs). */
export async function POST(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const b = await request.json().catch(() => ({}));
  try {
    if (Array.isArray(b.urls) && b.urls.length) {
      await queuePresenceCheck(auth.companyId, b.urls.slice(0, 30), true);
      return NextResponse.json({ checked: Math.min(30, b.urls.length) });
    }
    return NextResponse.json(await refreshCompanySources(auth.companyId));
  } catch (e) {
    return bad(errorMessage(e));
  }
}
