/**
 * Fixed-window counters for rate limits, budgets and alert de-duplication.
 * Upstash Redis (REST) when configured; otherwise an atomic Postgres upsert on UsageCounter.
 */
import { prisma } from "@/lib/prisma";

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

async function redisIncr(key: string, ttlSeconds: number): Promise<number> {
  const res = await fetch(`${REDIS_URL}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify([["INCR", key], ["EXPIRE", key, String(ttlSeconds), "NX"]]),
    cache: "no-store",
  });
  const data = (await res.json()) as Array<{ result: number }>;
  return Number(data?.[0]?.result ?? 0);
}

async function pgIncr(key: string, ttlSeconds: number, by = 1): Promise<number> {
  const expires = new Date(Date.now() + ttlSeconds * 1000);
  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "usage_counters" ("key", "count", "expiresAt") VALUES (${key}, ${by}, ${expires})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "usage_counters"."expiresAt" < now() THEN ${by} ELSE "usage_counters"."count" + ${by} END,
      "expiresAt" = CASE WHEN "usage_counters"."expiresAt" < now() THEN ${expires} ELSE "usage_counters"."expiresAt" END
    RETURNING "count"`;
  return Number(rows[0]?.count ?? 0);
}

/** Increment and return the new count for the current window. */
export async function incrCounter(key: string, ttlSeconds: number, by = 1): Promise<number> {
  if (REDIS_URL && REDIS_TOKEN && by === 1) {
    try {
      return await redisIncr(key, ttlSeconds);
    } catch {
      /* fall back to Postgres */
    }
  }
  return pgIncr(key, ttlSeconds, by);
}

export async function readCounter(key: string): Promise<number> {
  const row = await prisma.usageCounter.findUnique({ where: { key } });
  if (!row || row.expiresAt < new Date()) return 0;
  return row.count;
}

/** Delete a counter (Redis and the Postgres fallback). For tests and support tooling. */
export async function resetCounter(key: string): Promise<void> {
  if (REDIS_URL && REDIS_TOKEN) {
    await fetch(`${REDIS_URL}/del/${encodeURIComponent(key)}`, { method: "POST", headers: { Authorization: `Bearer ${REDIS_TOKEN}` } }).catch(() => null);
  }
  await prisma.usageCounter.deleteMany({ where: { key } });
}

/** True when the call is allowed (count after increment ≤ limit). */
export async function allow(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const n = await incrCounter(key, windowSeconds);
  return n <= limit;
}

export function dayKey(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}
