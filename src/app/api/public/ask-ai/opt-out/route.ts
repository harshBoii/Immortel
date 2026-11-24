import { json, preflight, publicSite } from "@/lib/askai/site";
import { sessionForSite } from "@/lib/askai/publicGuard";
import { optOutSession } from "@/lib/askai/leads";

export const OPTIONS = preflight;

export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const r = await publicSite(request, b.key);
  if (r.error) return r.error;
  const session = await sessionForSite(r.site.id, b.sessionId);
  if (!session) return json(request, { ok: true });
  await optOutSession(session);
  return json(request, { ok: true, optedOut: true });
}
