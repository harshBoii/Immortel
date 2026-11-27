/**
 * How crawler results are read — shared by the fix generator, the crawler page and its polling API, so the
 * page never shows something the fix queue treats as unreliable (and vice versa). Pure: no database access.
 */

type Issue = { code: string; detail: string };
export type PageRowLike = {
  url: string; httpStatus: number | null; verdict: string; issues: unknown; blockedBy: string | null;
  renderedChars: number; renderedExcerpt: string | null;
};

/** The site rate-limited our checker for this row (HTTP 429 / Cloudflare 1015): says nothing about AI bots. */
export const inconclusive = (p: Pick<PageRowLike, "httpStatus" | "verdict" | "issues">) =>
  p.verdict === "UNKNOWN" || p.httpStatus === 429 || ((p.issues as Issue[] | null) ?? []).some((i) => i.code === "RATE_LIMITED");

/** Endpoints/archives that aren't content pages (and are often firewalled for everyone) — mirrors the crawler. */
export const JUNK_PATH = /(xmlrpc\.php|\/wp-(admin|login|json|includes|content)|\/feed\/?$|\/rss|\/tag\/|\/author\/|\/cdn-cgi\/|\.php$|\/page\/\d+|\/amp\/?$|\/print\/?$|\/(login|log-in|signin|sign-in|register|signup|sign-up|logout|password|forgot-password|account|cart|checkout)(\/|$))/i;
const BLOCK_TEXT = /(access denied|attention required|you have been blocked|forbidden|just a moment|verify you are human|enable javascript and cookies)/i;

export const pathOf = (u: string) => {
  try {
    return new URL(u).pathname || "/";
  } catch {
    return "/";
  }
};

/** The bot was blocked AND a real browser (our render) got the same block page: a page-level block, not about AI bots. */
export const blockedForEveryone = (p: Pick<PageRowLike, "httpStatus" | "renderedChars" | "renderedExcerpt">) =>
  (p.httpStatus ?? 0) >= 400 && p.renderedChars > 0 && p.renderedChars < 3000 && BLOCK_TEXT.test(p.renderedExcerpt ?? "");

/** Prepare an audit for display: hide junk URLs, neutralise rate-limited rows, drop site findings we can't trust. */
export function presentAudit<A extends { siteIssues?: unknown; pages?: P[] | null }, P extends PageRowLike>(audit: A): A & { inconclusiveChecks: number } {
  const pages = (audit.pages ?? []).filter((p) => !JUNK_PATH.test(pathOf(p.url)));
  let limited = 0;
  const shown = pages.map((p) => {
    if (inconclusive(p)) {
      limited++;
      return {
        ...p, verdict: "UNKNOWN", blockedBy: null, readableRatio: 0, missingFacts: [], jsonLdTypes: [], metaRobots: [],
        rawExcerpt: "", renderedExcerpt: "", missingSections: [],
        issues: [{ code: "RATE_LIMITED", detail: "Not checked: the site was rate-limiting our checker, so this result says nothing about the AI bots" }],
      };
    }
    if (p.blockedBy && blockedForEveryone(p)) {
      return { ...p, blockedBy: null, verdict: "WARN", issues: [{ code: "HTTP_ERROR", detail: `Blocked for visitors too (HTTP ${p.httpStatus}) — not specific to AI bots` }] };
    }
    return p;
  });
  const site = ((audit.siteIssues as Issue[] | null) ?? []).filter(
    // Older audits reported a rate-limited robots.txt / llms.txt fetch as "missing".
    (i) => !(limited && (i.code === "NO_LLMS_TXT" || i.code === "NO_ROBOTS_TXT") && !((audit.siteIssues as Issue[] | null) ?? []).some((x) => x.code === "RATE_LIMITED")),
  );
  if (limited && !site.some((i) => i.code === "RATE_LIMITED")) {
    site.unshift({ code: "RATE_LIMITED", detail: `The site rate-limited our checker: ${limited} of ${shown.length} checks are inconclusive. This is about our checker, not the AI bots.` });
  }
  return { ...audit, pages: shown as unknown as P[], siteIssues: site, inconclusiveChecks: limited };
}

/**
 * Which check to show: the newest one, unless the site rate-limited most of it — then the newest check where at
 * least half the results are conclusive. Used by the crawler page and the overview so they always agree.
 */
export function pickReadableAudit<A extends { status: string; createdAt: Date; pages: Array<Pick<PageRowLike, "httpStatus" | "verdict" | "issues">> }>(
  audits: A[],
): { shown: A | null; latest: A | null; fellBack: boolean } {
  const latest = audits[0] ?? null;
  const readable = (a: A) => a.status === "DONE" && a.pages.length > 0 && a.pages.filter((p) => !inconclusive(p)).length >= a.pages.length / 2;
  if (!latest || latest.status !== "DONE" || readable(latest)) return { shown: latest, latest, fellBack: false };
  const older = audits.find(readable);
  return older ? { shown: older, latest, fellBack: true } : { shown: latest, latest, fellBack: false };
}
