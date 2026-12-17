import { isDealifyPlan, isPlanId } from "@/lib/subscription/plans";

/**
 * "Premium" = a workspace that has paid us. That is everyone on a Dealify tier (bought
 * outright or with a partner code) and anyone with a successful charge above $0, which
 * the Razorpay webhook records as `metadata.premiumSince`. Premium never limits or unlocks
 * features; it is recognition (badge) plus billing visibility.
 */
type SubLike = {
  plan: string;
  status: string;
  metadata: unknown;
  currentPeriodStart?: Date | null;
  createdAt?: Date | null;
};

function meta(sub: SubLike): Record<string, unknown> {
  return sub.metadata && typeof sub.metadata === "object" && !Array.isArray(sub.metadata)
    ? (sub.metadata as Record<string, unknown>)
    : {};
}

export function isPremium(sub: SubLike | null | undefined): boolean {
  if (!sub || sub.status !== "ACTIVE") return false;
  if (isPlanId(sub.plan) && isDealifyPlan(sub.plan)) return true;
  return typeof meta(sub).premiumSince === "string";
}

/** When the workspace became Premium, as an ISO string, if known. */
export function premiumSince(sub: SubLike | null | undefined): string | null {
  if (!isPremium(sub) || !sub) return null;
  const recorded = meta(sub).premiumSince;
  if (typeof recorded === "string") return recorded;
  return (sub.currentPeriodStart ?? sub.createdAt)?.toISOString() ?? null;
}
