/** TypeScript twin of the engine service's normalize_url (kept identical; see normalize.test.ts). */
const TRACKING = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id", "gclid", "fbclid", "msclkid",
  "mc_cid", "mc_eid", "ref", "ref_src", "igshid", "si", "_hsenc", "_hsmi", "yclid", "spm",
]);

export function normalizeUrl(input: string): string {
  if (!input) return "";
  let raw = input.trim();
  if (!raw.includes("://")) raw = `https://${raw}`;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return input.trim();
  }
  const scheme = u.protocol.replace(":", "").toLowerCase();
  let host = u.hostname.toLowerCase();
  if (host.startsWith("www.")) host = host.slice(4);
  const port = u.port && !((scheme === "http" && u.port === "80") || (scheme === "https" && u.port === "443")) ? `:${u.port}` : "";
  const params = [...u.searchParams.entries()]
    .filter(([k]) => !TRACKING.has(k.toLowerCase()) && !k.toLowerCase().startsWith("utm_"))
    .sort(([a, av], [b, bv]) => (a === b ? av.localeCompare(bv) : a.localeCompare(b)));
  let path = u.pathname || "/";
  if (path.length > 1 && path.endsWith("/")) path = path.replace(/\/+$/, "");
  const qs = params.length ? `?${new URLSearchParams(params).toString()}` : "";
  return `${scheme}://${host}${port}${path}${qs}`;
}
