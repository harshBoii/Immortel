import { randomInt } from "node:crypto";
import { json, preflight, publicSite } from "@/lib/askai/site";
import { clientIpHash, rateLimited } from "@/lib/askai/publicGuard";
import { incrCounter, readCounter } from "@/lib/askai/counters";
import { hashValue } from "@/lib/askai/crypto";
import { forgetByEmail } from "@/lib/askai/leads";
import { sendEmail } from "@/lib/email/send";
import { brandKnowledge } from "@/lib/askai/knowledge";

export const OPTIONS = preflight;

/** "Forget me": request a code by email, then confirm it to delete chats and Ask AI leads. */
export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const r = await publicSite(request, b.key);
  if (r.error) return r.error;
  const limited = await rateLimited(request, "forget", clientIpHash(request), 5, 3600);
  if (limited) return limited;
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(request, { ok: false, errors: { email: "Enter a valid email" } }, { status: 422 });
  const base = `forget:${r.site.id}:${hashValue(email)}`;
  if (b.step === "confirm") {
    const code = String(b.code ?? "").replace(/\D/g, "");
    if (!code || !(await readCounter(`${base}:${code}`))) return json(request, { ok: false, errors: { code: "That code is not valid or has expired" } }, { status: 422 });
    const res = await forgetByEmail(r.site.companyId, email);
    return json(request, { ok: true, deleted: res });
  }
  const code = String(randomInt(100000, 1000000));
  await incrCounter(`${base}:${code}`, 15 * 60);
  const k = await brandKnowledge(r.site.companyId);
  await sendEmail({ to: email, subject: `Your ${k.brandName} deletion code`, html: `<p>Your code is <b>${code}</b>. It expires in 15 minutes.</p>` });
  return json(request, { ok: true, sent: true });
}
