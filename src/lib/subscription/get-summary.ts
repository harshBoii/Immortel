import { prisma } from "@/lib/prisma";
import { FEATURES, USAGE_FIELD, type Feature } from "@/lib/subscription/effective-quota";
import { ensureCurrentUsagePeriod } from "@/lib/subscription/rollover";
import { isPremium, premiumSince } from "@/lib/subscription/premium";
import {
  APP_TIERS,
  normalizeTier,
  getSignupTier,
  isSignupTierId,
  widgetPricing,
  type SignupTierId,
} from "@/lib/subscription/signup-tiers";

const FEATURE_LABEL: Record<Feature, string> = {
  radarScans: "Radar scans",
  bountyGenerator: "Bounty generations",
  seoPageGeneration: "SEO pages",
  rivalsAnalysis: "Rival analyses",
};

/** The plan a workspace is on: recorded at signup or on the plan page; Free if unknown. */
export function tierFromMetadata(metadata: unknown): SignupTierId {
  const raw =
    metadata && typeof metadata === "object"
      ? (metadata as Record<string, unknown>).signupTier
      : undefined;
  return isSignupTierId(raw) ? normalizeTier(raw) : "payg";
}

/**
 * Plan & usage for the workspace plan page. Plans are the public ones from the landing
 * page minus the separate Free card (Pay as you go / Enterprise); features have no quotas, so usage is shown
 * as activity counts. AI enquiries are counted against the free allowance.
 */
export async function getSubscriptionSummary(companyId: string) {
  await ensureCurrentUsagePeriod(companyId);

  const [sub, enquiriesUsed] = await Promise.all([
    prisma.subscription.findUnique({
      where: { companyId },
      include: { usage: { orderBy: { periodStart: "desc" }, take: 1 } },
    }),
    // An "AI enquiry" = an Ask AI conversation in which the visitor asked something.
    prisma.askAiSession.count({
      where: { companyId, optedOut: false, visitorTurns: { gt: 0 } },
    }),
  ]);

  const enquiries = {
    used: enquiriesUsed,
    free: widgetPricing.freeAiEnquiries,
    freeRemaining: Math.max(0, widgetPricing.freeAiEnquiries - enquiriesUsed),
    trackedQueryPriceCents: widgetPricing.trackedQueryPriceCents,
    currency: widgetPricing.currency,
  };

  if (!sub) {
    return { subscription: null, tiers: APP_TIERS, usage: null, enquiries };
  }

  const premium = isPremium(sub);
  // Paid Dealify workspaces predate the public tiers: unless they picked one since,
  // they are shown as Premium rather than as Free.
  const hasChosenTier = isSignupTierId(
    sub.metadata && typeof sub.metadata === "object"
      ? (sub.metadata as Record<string, unknown>).signupTier
      : undefined
  );
  const tier: SignupTierId | null = premium && !hasChosenTier ? null : tierFromMetadata(sub.metadata);
  const usageRecord = sub.usage[0] ?? null;

  return {
    subscription: {
      tier,
      tierName: tier ? getSignupTier(tier).name : "Premium",
      premium,
      premiumSince: premiumSince(sub),
      status: sub.status,
      /** A card is on file once Razorpay confirmed the card mandate (subscription ACTIVE). */
      cardSaved: sub.status === "ACTIVE",
    },
    tiers: APP_TIERS,
    usage: usageRecord
      ? {
          periodStart: usageRecord.periodStart.toISOString(),
          periodEnd: usageRecord.periodEnd.toISOString(),
          activity: FEATURES.map((feature) => ({
            key: feature,
            label: FEATURE_LABEL[feature],
            used: usageRecord[USAGE_FIELD[feature]] ?? 0,
          })),
        }
      : null,
    enquiries,
  };
}
