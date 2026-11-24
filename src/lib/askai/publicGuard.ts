import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { allow } from "./counters";
import { json } from "./site";

export function clientIpHash(request: Request): string {
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
  return createHash("sha256").update(`ip:${ip}`).digest("hex").slice(0, 24);
}

/** Per-visitor / per-IP rate limit. Returns a 429 response when exceeded. */
export async function rateLimited(request: Request, scope: string, id: string, limit: number, windowSeconds: number) {
  const ok = await allow(`rl:${scope}:${id}:${Math.floor(Date.now() / 1000 / windowSeconds)}`, limit, windowSeconds);
  return ok ? null : json(request, { error: "Too many requests. Please wait a moment." }, { status: 429 });
}

export async function sessionForSite(siteId: string, sessionId: unknown) {
  if (typeof sessionId !== "string" || sessionId.length > 40) return null;
  return prisma.askAiSession.findFirst({ where: { id: sessionId, siteId } });
}

const BOT_UA = /(bot|crawler|spider|crawling|headlesschrome|lighthouse|gptbot|claudebot|perplexitybot|bingpreview|facebookexternalhit|slurp)/i;
export function isBot(request: Request): boolean {
  return BOT_UA.test(request.headers.get("user-agent") ?? "");
}
