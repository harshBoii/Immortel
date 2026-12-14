/**
 * Client for the Python engine service (FloaticAI). It is the only component that calls engine
 * APIs; Floatic talks to it with a shared secret in both directions.
 */
import type { Engine } from "./metrics";

export function engineBaseUrl(): string {
  const base = process.env.ENGINE_SERVICE_URL || process.env.MICROSERVICE_URL;
  if (!base) throw new Error("ENGINE_SERVICE_URL (or MICROSERVICE_URL) is not configured");
  return base.replace(/\/$/, "");
}

export function sharedSecret(): string {
  // FLOATIC_* is the current name; FLOATIC_* is still read so existing deployments keep working.
  return process.env.FLOATIC_WEBHOOK_SECRET || process.env.IMMORTEL_WEBHOOK_SECRET || process.env.AUTH_SECRET || "";
}

/** Public base URL the engine service uses to call our webhooks. */
export function appBaseUrl(): string {
  return (
    process.env.APP_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.FLOATIC_API_BASE_URL ||
    process.env.IMMORTEL_API_BASE_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export function verifyIncomingSecret(request: Request): boolean {
  const secret = sharedSecret();
  if (!secret) return true;
  // x-floatic-secret is current; x-floatic-secret is accepted from an engine service not yet redeployed.
  return (request.headers.get("x-floatic-secret") ?? request.headers.get("x-immortel-secret")) === secret;
}

/** The shared-secret headers. The legacy name is sent too until both services run the Floatic build. */
export function secretHeaders(secret: string): Record<string, string> {
  return { "x-floatic-secret": secret, "x-immortel-secret": secret };
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  const s = sharedSecret();
  if (s) Object.assign(h, secretHeaders(s));
  return h;
}

export async function enginePost<T>(path: string, body: unknown, timeoutMs = 120_000): Promise<T> {
  const res = await fetch(`${engineBaseUrl()}${path}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Engine service ${path} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return (await res.json()) as T;
}

/** Raw streaming response (SSE) from the engine service. */
export async function engineStream(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const res = await fetch(`${engineBaseUrl()}${path}`, {
    method: "POST",
    headers: { ...headers(), Accept: "text/event-stream" },
    body: JSON.stringify(body),
    signal,
    cache: "no-store",
  });
  if (!res.ok || !res.body) throw new Error(`Engine stream ${path} failed (${res.status})`);
  return res;
}

export type EngineStatus = { engine: Engine; label: string; model: string; webSearch: boolean; available: boolean; configVersion: number };

let statusCache: { at: number; value: EngineStatus[] } | null = null;

export async function getEngineStatus(force = false): Promise<EngineStatus[]> {
  if (!force && statusCache && Date.now() - statusCache.at < 5 * 60_000) return statusCache.value;
  const res = await fetch(`${engineBaseUrl()}/engines/status`, { headers: headers(), cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Engine status failed (${res.status})`);
  const data = (await res.json()) as { engines: EngineStatus[] };
  statusCache = { at: Date.now(), value: data.engines };
  return data.engines;
}

export async function availableEngines(): Promise<Engine[]> {
  try {
    return (await getEngineStatus()).filter((e) => e.available).map((e) => e.engine);
  } catch {
    return [];
  }
}

/** Common answer shape returned by every adapter. */
export type EngineAnswer = {
  engine: Engine;
  model: string;
  configVersion: number;
  settings: Record<string, unknown>;
  text: string;
  citations: Array<{ url: string; title: string; position: number }>;
  usage: { inputTokens: number; outputTokens: number; toolCalls: number };
  costUsd: number;
  latencyMs: number;
  rawResponseKey: string | null;
  status: "OK" | "ERROR" | "UNAVAILABLE";
  error?: string;
};

export type AnswerAnalysis = {
  mentions: Array<{ name: string; isSelf: boolean; count: number; firstIndex: number; rank: number | null }>;
  brandMentioned: boolean;
  ownCited: boolean;
  citations: Array<{
    url: string; normalizedUrl: string; domain: string; title: string; position: number | null;
    isOwn: boolean; competitorName: string | null;
  }>;
  claims?: Array<{ factKey: string | null; statedValue: string; quote: string; verdict: string; likelySourceUrl?: string | null }>;
};
