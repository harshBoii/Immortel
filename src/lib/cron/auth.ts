import { Receiver } from "@upstash/qstash";

/**
 * Cron auth: accepts `Authorization: Bearer $CRON_SECRET` (Vercel Cron / manual) or a valid QStash
 * signature (`Upstash-Signature`, verified with QSTASH_CURRENT_SIGNING_KEY / QSTASH_NEXT_SIGNING_KEY),
 * so QStash schedules work with GET or POST and without forwarding the Authorization header.
 */
export async function cronAuthorized(request: Request): Promise<boolean> {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") === `Bearer ${secret}`) return true;
  const signature = request.headers.get("upstash-signature");
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY;
  if (!signature || !currentSigningKey || !nextSigningKey) return false;
  try {
    const body = await request.clone().text();
    return await new Receiver({ currentSigningKey, nextSigningKey }).verify({ signature, body });
  } catch {
    return false;
  }
}
