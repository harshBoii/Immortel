/** Public-widget plumbing: site lookup by public key, origin checks, CORS, JSON helpers. */
import { NextResponse } from "next/server";
import type { Site } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { defaultForms, DEFAULT_QUALIFICATION, type FormDef, type QualificationField } from "./forms";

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
  return site.domains.some((d) => {
    const dom = d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    return host === dom || host.endsWith(`.${dom}`);
  });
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

/** Resolve the site for a public request and enforce the origin check. */
export async function publicSite(request: Request, siteKey: string | null | undefined) {
  const site = await siteByKey(siteKey);
  if (!site) return { error: json(request, { error: "Unknown site key" }, { status: 404 }) } as const;
  if (!originAllowed(site, request.headers.get("origin"))) {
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
