/**
 * Allowed-domain rules for the Ask AI widget. A site's domain also allows its subdomains, so a bare
 * shared-hosting suffix (framer.app, webflow.io, …) would allow every site on that platform: refuse those
 * and ask for the site's own address instead (e.g. amazing-oval-740421.framer.app).
 */

/** Shared hosting suffixes where each customer gets a subdomain. Label is shown next to staging addresses. */
export const SHARED_HOSTS: Record<string, string> = {
  "framer.app": "Framer",
  "framer.website": "Framer",
  "framer.ai": "Framer",
  "framercanvas.com": "Framer",
  "webflow.io": "Webflow",
  "wordpress.com": "WordPress.com",
  "wpcomstaging.com": "WordPress.com",
  "wpengine.com": "WP Engine",
  "wixsite.com": "Wix",
  "squarespace.com": "Squarespace",
  "myshopify.com": "Shopify",
  "vercel.app": "Vercel",
  "netlify.app": "Netlify",
  "pages.dev": "Cloudflare Pages",
  "github.io": "GitHub Pages",
  "herokuapp.com": "Heroku",
  "onrender.com": "Render",
  "carrd.co": "Carrd",
  "notion.site": "Notion",
  "super.site": "Super",
  "ghost.io": "Ghost",
  "hubspotpagebuilder.com": "HubSpot",
};

const HOST_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

/** "https://www.Acme.com/pricing" → "acme.com". Returns null when what's left isn't a hostname. */
export function normalizeDomain(input: string): string | null {
  const host = String(input ?? "")
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "")
    .replace(/^www\./, "");
  return host && HOST_RE.test(host) ? host : null;
}

/** The platform a staging address belongs to ("Framer" for x.framer.app), or null for the customer's own domain. */
export function platformOf(domain: string): string | null {
  for (const [suffix, name] of Object.entries(SHARED_HOSTS)) {
    if (domain.endsWith(`.${suffix}`)) return name;
  }
  return null;
}

/** Why a (normalized) domain can't be allowed, or null when it's fine. */
export function domainProblem(domain: string): string | null {
  if (domain === "localhost" || /^\d{1,3}(\.\d{1,3}){3}$/.test(domain)) return null;
  if (!domain.includes(".")) return `“${domain}” isn't a full domain — use something like ${domain}.com`;
  const platform = SHARED_HOSTS[domain];
  if (platform) {
    return `“${domain}” would allow every ${platform} site. Add your site's own address instead, e.g. your-site.${domain}`;
  }
  return null;
}

/** Normalize, de-duplicate and validate a list. Returns the clean list or the first problem. */
export function cleanDomains(list: unknown[], max = 10): { domains: string[] } | { error: string } {
  const out: string[] = [];
  for (const raw of list) {
    if (String(raw ?? "").trim() === "") continue;
    const d = normalizeDomain(String(raw));
    if (!d) return { error: `“${String(raw).slice(0, 80)}” isn't a valid domain` };
    const problem = domainProblem(d);
    if (problem) return { error: problem };
    if (!out.includes(d)) out.push(d);
  }
  if (out.length > max) return { error: `Up to ${max} domains per site` };
  return { domains: out };
}

/** Is `host` (already normalized) covered by one of the allowed domains (subdomains included)? */
export function hostCovered(host: string, domains: string[]): boolean {
  return domains.some((d) => {
    const dom = normalizeDomain(d);
    return !!dom && (host === dom || host.endsWith(`.${dom}`));
  });
}

export type BlockedOrigin = { host: string; count: number; firstAt: string; lastAt: string; url: string | null };
