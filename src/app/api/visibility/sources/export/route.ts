import { companyOr401, csv } from "@/lib/visibility/apiAuth";
import { loadSourceMap } from "@/lib/sources/refresh";

export async function GET(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const pitch = new URL(request.url).searchParams.get("pitch") === "1";
  let rows = await loadSourceMap(auth.companyId);
  if (pitch) rows = rows.filter((r) => r.pitchScore > 0).sort((a, b) => b.pitchScore - a.pitchScore);
  return csv(rows.map((r) => ({
    url: r.normalizedUrl, domain: r.domain, title: r.title, type: r.kindReliable ? r.kind : "", cited: r.cited, engines: r.engines, prompts: r.prompts,
    you_present: r.brandPresent == null ? "unchecked" : r.brandPresent ? "yes" : "no", competitors_present: r.competitorsPresent,
    pitch_score: r.pitchScore, pitch_status: r.pitchStatus, contact_note: r.contactNote, wrong_facts: r.wrongFactKeys,
  })), pitch ? "pitch-list.csv" : "sources.csv");
}
