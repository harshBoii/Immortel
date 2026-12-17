import { createHmac, timingSafeEqual } from "crypto";

/** How long a reset link works. */
export const RESET_TTL_MS = 30 * 60 * 1000;

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET must be set and at least 16 characters");
  return s;
}

function signature(companyId: string, expiresAt: number, passwordHash: string | null) {
  // Tying the signature to the current password hash makes the link single-use: once the
  // password changes (by this link or any other way) every earlier link stops working.
  return createHmac("sha256", secret())
    .update(`password-reset:${companyId}:${expiresAt}:${passwordHash ?? ""}`)
    .digest("hex");
}

/** A signed, expiring reset token. No database row: nothing to clean up or leak. */
export function createResetToken(companyId: string, passwordHash: string | null): string {
  const expiresAt = Date.now() + RESET_TTL_MS;
  const sig = signature(companyId, expiresAt, passwordHash);
  return Buffer.from(`${companyId}.${expiresAt}.${sig}`).toString("base64url");
}

/** The company id a token claims, before it is checked against that company's password. */
export function readResetToken(token: string): { companyId: string; expiresAt: number; sig: string } | null {
  let raw: string;
  try {
    raw = Buffer.from(token, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const [companyId, exp, sig] = raw.split(".");
  const expiresAt = Number(exp);
  if (!companyId || !sig || !Number.isFinite(expiresAt)) return null;
  return { companyId, expiresAt, sig };
}

/** True when the token is unexpired and was made for this company's current password. */
export function verifyResetToken(
  parsed: { companyId: string; expiresAt: number; sig: string },
  passwordHash: string | null
): boolean {
  if (parsed.expiresAt < Date.now()) return false;
  const expected = signature(parsed.companyId, parsed.expiresAt, passwordHash);
  if (parsed.sig.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(parsed.sig, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}
