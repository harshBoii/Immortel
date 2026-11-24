/** AES-256-GCM for visitor contact data at rest, plus key/token generation. */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key(): Buffer {
  const secret = process.env.ASK_AI_SIGNING_SECRET || process.env.AUTH_SECRET;
  if (!secret) throw new Error("ASK_AI_SIGNING_SECRET or AUTH_SECRET must be set");
  return createHash("sha256").update(`ask-ai:${secret}`).digest();
}

export function encryptJson(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}

export function decryptJson<T = unknown>(payload: string): T {
  const [iv, tag, enc] = payload.split(".").map((p) => Buffer.from(p, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8")) as T;
}

export function newSiteKey(): string {
  return `pk_${randomBytes(18).toString("base64url")}`;
}

export function newToken(): string {
  return randomBytes(24).toString("base64url");
}

export function hashValue(v: string): string {
  return createHash("sha256").update(v.trim().toLowerCase()).digest("hex").slice(0, 40);
}
