import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { beginGoogleAuth, googleConfigured, type GoogleIntent } from "@/lib/google-oauth";

/** GET /api/auth/google/start?intent=login|signup|link — off to Google's account picker. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get("intent");
  const intent: GoogleIntent = raw === "link" ? "link" : raw === "signup" ? "signup" : "login";
  const back = intent === "link" ? "/workspace/account" : intent === "signup" ? "/register" : "/login";

  if (!googleConfigured()) return NextResponse.redirect(new URL(`${back}?google=unavailable`, url.origin));
  if (intent === "link" && !(await getSession())) return NextResponse.redirect(new URL("/login", url.origin));

  return NextResponse.redirect(await beginGoogleAuth(intent, request.url));
}
