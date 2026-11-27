import Link from "next/link";

/**
 * Shown on screens that still read legacy radar data (Tavily search + LLM summary,
 * single run). Keeps users from mistaking it for real engine answers.
 */
export function LegacyMethodBanner({ lastRunAt }: { lastRunAt?: Date | string | null }) {
  const when = lastRunAt ? new Date(lastRunAt).toLocaleDateString() : null;
  return (
    <div className="mx-auto mb-3 max-w-6xl rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
      <span className="font-semibold">Legacy method · simulated.</span>{" "}
      These numbers come from an LLM summary of web search results (one run per prompt), not
      from real engine answers{when ? ` · last run ${when}` : ""}. Empty values mean “not enough
      data”. For real answers from AI engines&apos; official APIs, with sample sizes and ranges, open{" "}
      <Link href="/visibility" className="underline font-medium">
        AI Visibility
      </Link>
      .
    </div>
  );
}
