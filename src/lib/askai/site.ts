/** Public-widget plumbing: site lookup by public key, origin checks, CORS, JSON helpers. */
import { NextResponse } from "next/server";
import type { Site } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { defaultForms, DEFAULT_QUALIFICATION, type FormDef, type QualificationField } from "./forms";
import { hostCovered, normalizeDomain, type BlockedOrigin } from "./domains";

const cache = new Map<string, { at: number; site: Site | null }>();

export async function siteByKey(siteKey: string | null | undefined): Promise<Site | null> {
  if (!siteKey || !/^pk_[A-Za-z0-9_-]{10,60}$/.test(siteKey)) return null;
  const hit = cache.get(siteKey);
  if (hit && Date.now() - hit.at < 30_000) return hit.site;
  const site = await prisma.site.findUnique({ where: { siteKey } });
  cache.set(siteKey, { at: Date.now(), site });
  return site;
}

export function invalidateSite(siteKey: string) {
  cache.delete(siteKey);
}

function hostOf(origin: string | null): string | null {
  if (!origin) return null;
  try {
    return new URL(origin).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Origin must match one of the site's domains (subdomains allowed). Localhost allowed outside production. */
export function originAllowed(site: Site, origin: string | null): boolean {
  const host = hostOf(origin);
  if (!host) return false;
  if ((host === "localhost" || host === "127.0.0.1") && process.env.NODE_ENV !== "production") return true;
  // The widget preview page is served from Immortel itself.
  const appHost = hostOf(process.env.NEXT_PUBLIC_APP_PRODUCTION_URL || process.env.NEXT_PUBLIC_APP_URL || null);
  if (appHost && host === appHost) return true;
  return hostCovered(host, site.domains);
}

/** Last write per site+host, so a busy page on a blocked domain costs one DB write per 10 minutes. */
const blockedWrites = new Map<string, number>();
const BLOCKED_WRITE_EVERY = 600_000;
const MAX_BLOCKED = 10;

/**
 * Remember that the widget ran on a domain this site doesn't allow, so Widget setup can say why the row
 * isn't showing and offer to allow it. Best effort: never throws, never delays the response much.
 */
export async function recordBlockedOrigin(site: Site, origin: string | null, referer: string | null): Promise<void> {
  const host = hostOf(origin);
  if (!host || host === "localhost" || host === "127.0.0.1" || !normalizeDomain(host)) return;
  const k = `${site.id}|${host}`;
  const last = blockedWrites.get(k);
  if (last && Date.now() - last < BLOCKED_WRITE_EVERY) return;
  blockedWrites.set(k, Date.now());
  try {
    const fresh = await prisma.site.findUnique({ where: { id: site.id }, select: { blockedOrigins: true } });
    const list = ((fresh?.blockedOrigins as unknown as BlockedOrigin[]) ?? []).filter((b) => b && typeof b.host === "string");
    const now = new Date().toISOString();
    const url = referer ? referer.slice(0, 500) : null;
    const hit = list.find((b) => b.host === host);
    if (hit) Object.assign(hit, { count: hit.count + 1, lastAt: now, url: url ?? hit.url });
    else list.push({ host, count: 1, firstAt: now, lastAt: now, url });
    list.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
    await prisma.site.update({ where: { id: site.id }, data: { blockedOrigins: list.slice(0, MAX_BLOCKED) as object[] } });
  } catch {
    // Diagnostics only — the 403 still goes out.
  }
}

export function corsHeaders(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function preflight(request: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}

export function json(request: Request, body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
  return NextResponse.json(body, { status: init.status ?? 200, headers: { ...corsHeaders(request.headers.get("origin")), ...(init.headers ?? {}) } });
}

/**
 * The page origin a widget request came from. Browsers omit `Origin` on same-origin GETs (e.g. the widget
 * running on Immortel's own pages, like the Flotic landing footer), so fall back to the Referer, then to
 * this request's own origin when the browser marks it same-origin.
 */
export function requestOrigin(request: Request): string | null {
  const origin = request.headers.get("origin");
  if (origin && origin !== "null") return origin;
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).origin;
    } catch {
      // fall through
    }
  }
  if (request.headers.get("sec-fetch-site") === "same-origin") {
    try {
      return new URL(request.url).origin;
    } catch {
      return null;
    }
  }
  return null;
}

/** Resolve the site for a public request and enforce the origin check. */
export async function publicSite(request: Request, siteKey: string | null | undefined) {
  const site = await siteByKey(siteKey);
  if (!site) return { error: json(request, { error: "Unknown site key" }, { status: 404 }) } as const;
  const origin = requestOrigin(request);
  if (!originAllowed(site, origin)) {
    await recordBlockedOrigin(site, origin, request.headers.get("referer"));
    return { error: json(request, { error: "This domain is not allowed for this site key" }, { status: 403 }) } as const;
  }
  if (site.status === "PAUSED") return { error: json(request, { error: "paused" }, { status: 423 }) } as const;
  return { site } as const;
}

export function siteForms(site: Site, brand: string): FormDef[] {
  const configured = (site.forms as unknown as FormDef[]) ?? [];
  return configured.length ? configured : defaultForms(brand, siteQualification(site));
}

export function siteQualification(site: Site): QualificationField[] {
  const q = (site.qualification as unknown as QualificationField[]) ?? [];
  return q.length ? q : DEFAULT_QUALIFICATION;
}

export function requestCountry(request: Request): string | null {
  return request.headers.get("x-vercel-ip-country") || request.headers.get("cf-ipcountry") || null;
}

export function needsOptIn(site: Site, country: string | null): boolean {
  return site.consentMode === "STRICT_REGIONS" && !!country && site.strictRegions.map((r) => r.toUpperCase()).includes(country.toUpperCase());
}

export const DEFAULT_NOTICE =
  "Your questions are sent to the AI engines shown, without your contact details. Chats are saved so {brand} can follow up.";
