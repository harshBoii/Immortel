import { prisma } from "@/lib/prisma";
import { type Feature } from "@/lib/subscription/effective-quota";
import { ensureCurrentUsagePeriod } from "@/lib/subscription/rollover";

export type { Feature };

/**
 * Access gate for metered features.
 *
 * The old per-feature quotas (from the Dealify tiers) are gone: every plan (Free, Pay as
 * you go, Enterprise) gets every feature. The only requirement is an ACTIVE subscription,
 * which a workspace gets once its card is saved at signup. Usage is still counted (see
 * increment-usage) so pay-as-you-go billing has the numbers.
 */
const INACTIVE_REASON = "Save a card to activate your workspace (Plan & usage).";

export class SubscriptionLimitError extends Error {
  constructor(
    message: string,
    public readonly usage?: { used: number; quota: number; remaining: number }
  ) {
    super(message);
    this.name = "SubscriptionLimitError";
  }
}

export async function requireLimit(companyId: string, feature: Feature) {
  const limit = await checkLimit(companyId, feature);
  if (!limit.allowed) {
    throw new SubscriptionLimitError(limit.reason ?? INACTIVE_REASON);
  }
  return limit;
}

type LimitResult =
  | { allowed: true; reason?: undefined; used?: undefined; quota?: undefined; remaining?: undefined }
  | { allowed: false; reason: string; used?: undefined; quota?: undefined; remaining?: undefined };

// `feature` is kept so call sites stay unchanged and per-feature rules can return later.
export async function checkLimit(companyId: string, _feature: Feature): Promise<LimitResult> {
  // Keeps the current usage row in place so incrementUsage has somewhere to count.
  await ensureCurrentUsagePeriod(companyId);

  const sub = await prisma.subscription.findUnique({
    where: { companyId },
    select: { status: true },
  });

  if (!sub || sub.status !== "ACTIVE") {
    return { allowed: false, reason: INACTIVE_REASON };
  }
  return { allowed: true };
}
