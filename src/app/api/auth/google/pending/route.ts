import { NextResponse } from "next/server";
import { clearPendingGoogleSignup, getPendingGoogleSignup } from "@/lib/google-oauth";

/** The Google identity waiting for signup to finish (email + name to prefill), if any. */
export async function GET() {
  const g = await getPendingGoogleSignup();
  return NextResponse.json({ google: g ? { email: g.email, name: g.name } : null });
}

/** "Use a different email": forget the pending Google identity. */
export async function DELETE() {
  await clearPendingGoogleSignup();
  return NextResponse.json({ ok: true });
}
