/**
 * Sign in with Google: server-side OAuth 2.0 authorization-code flow with PKCE and state.
 *
 * Scopes are only `openid email profile` (non-sensitive), so the Google consent screen needs no app review.
 * The ID token comes straight from Google's token endpoint over TLS; we still check its issuer, audience and
 * expiry, and only accept emails Google has verified.
 *
 * Short-lived state (the OAuth round trip, and a Google identity waiting for signup to finish) lives in
 * httpOnly cookies signed with AUTH_SECRET.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export type GoogleIntent = "login" | "signup" | "link";
export type GoogleIdentity = { sub: string; email: string; name: string };

const FLOW_COOKIE = "g_oauth";
const PENDING_COOKIE = "g_signup";
const FLOW_TTL_S = 10 * 60;
const PENDING_TTL_S = 60 * 60;

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET must be set");
  return s;
}

function env(name: string): string {
  const v = (process.env[name] ?? "").trim().replace(/^["']|["']$/g, "");
  if (!v) throw new Error(`${name} is not configured`);
  return v;
}

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

const b64url = (b: Buffer) => b.toString("base64url");

/** Value = base64url(json).hmac; rejects tampering and expired payloads. */
function seal(data: object, ttlS: number): string {
  const body = b64url(Buffer.from(JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + ttlS })));
  const sig = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function unseal<T>(value: string | undefined): T | null {
  if (!value) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { exp: number };
    return data.exp > Date.now() / 1000 ? data : null;
  } catch {
    return null;
  }
}

const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

/** The redirect URI registered in Google Cloud. Explicit env wins; otherwise this request's own origin. */
export function redirectUri(requestUrl: string): string {
  const explicit = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  return `${new URL(requestUrl).origin}/api/auth/google/callback`;
}

/** Start the round trip: remember state + PKCE verifier + intent, and return Google's consent URL. */
export async function beginGoogleAuth(intent: GoogleIntent, requestUrl: string): Promise<string> {
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  (await cookies()).set(FLOW_COOKIE, seal({ state, verifier, intent }, FLOW_TTL_S), cookieOpts(FLOW_TTL_S));

  const params = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    redirect_uri: redirectUri(requestUrl),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** Finish the round trip: check state, swap the code for tokens, and read the verified identity. */
export async function completeGoogleAuth(
  requestUrl: string
): Promise<{ intent: GoogleIntent; identity: GoogleIdentity } | { error: string }> {
  const url = new URL(requestUrl);
  const jar = await cookies();
  const flow = unseal<{ state: string; verifier: string; intent: GoogleIntent }>(jar.get(FLOW_COOKIE)?.value);
  jar.delete(FLOW_COOKIE);

  if (url.searchParams.get("error")) return { error: "cancelled" };
  const code = url.searchParams.get("code");
  if (!flow || !code || url.searchParams.get("state") !== flow.state) return { error: "expired" };

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      redirect_uri: redirectUri(requestUrl),
      grant_type: "authorization_code",
      code_verifier: flow.verifier,
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    console.error("[google-oauth] token exchange failed", res.status, (await res.text().catch(() => "")).slice(0, 300));
    return { error: "failed" };
  }
  const tokens = (await res.json()) as { id_token?: string };
  const claims = decodeIdToken(tokens.id_token);
  if (!claims) return { error: "failed" };
  if (!claims.email_verified) return { error: "unverified" };
  return {
    intent: flow.intent,
    identity: { sub: claims.sub, email: claims.email.toLowerCase(), name: claims.name ?? "" },
  };
}

type IdClaims = { iss: string; aud: string; exp: number; sub: string; email: string; email_verified: boolean; name?: string };

function decodeIdToken(idToken: string | undefined): IdClaims | null {
  if (!idToken) return null;
  try {
    const c = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8")) as IdClaims;
    const issOk = c.iss === "https://accounts.google.com" || c.iss === "accounts.google.com";
    if (!issOk || c.aud !== env("GOOGLE_CLIENT_ID") || c.exp < Date.now() / 1000 || !c.sub || !c.email) return null;
    return c;
  } catch {
    return null;
  }
}

/* -------- a Google identity waiting for signup to finish (no account yet, or an unfinished one) -------- */

export async function setPendingGoogleSignup(identity: GoogleIdentity) {
  (await cookies()).set(PENDING_COOKIE, seal(identity, PENDING_TTL_S), cookieOpts(PENDING_TTL_S));
}

export async function getPendingGoogleSignup(): Promise<GoogleIdentity | null> {
  return unseal<GoogleIdentity>((await cookies()).get(PENDING_COOKIE)?.value);
}

export async function clearPendingGoogleSignup() {
  (await cookies()).delete(PENDING_COOKIE);
}
