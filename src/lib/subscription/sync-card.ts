import { SubscriptionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getRazorpayClient,
  razorpayCustomerIdFromMetadata,
} from "@/lib/subscription/razorpay-checkout";
import { triggerGeoAutoSeed } from "@/lib/subscription/trigger-geo-auto-seed";

export type SavedCard = { brand: string; last4: string; type: string | null };

export type CardStatus = {
  cardSaved: boolean;
  card: SavedCard | null;
  /** True when this call found the card at Razorpay and activated the workspace. */
  activated: boolean;
};

function addMonths(date: Date, months: number) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

/** Recurring-token states in which the card can no longer be charged. */
const DEAD_TOKEN_STATES = new Set(["rejected", "cancelled", "paused", "expired", "deleted"]);

/**
 * Ask Razorpay directly whether this workspace has a saved card (a recurring card token
 * on the workspace's Razorpay customer), instead of relying only on the webhook. If
 * Razorpay has one and our row is not ACTIVE yet, activate it here, exactly as the
 * card-mandate webhook would.
 *
 * Workspaces that saved their card with the previous provider have no Razorpay customer;
 * their row is left exactly as it is and reported from its own status.
 */
export async function syncSavedCard(companyId: string): Promise<CardStatus> {
  const sub = await prisma.subscription.findUnique({
    where: { companyId },
    select: { id: true, status: true, currentPeriodStart: true, metadata: true },
  });

  const customerId = razorpayCustomerIdFromMetadata(sub?.metadata);
  if (!customerId) {
    return { cardSaved: sub?.status === SubscriptionStatus.ACTIVE, card: null, activated: false };
  }

  const rzp = getRazorpayClient();
  const tokens = await rzp.customers.fetchTokens(customerId);

  let mandate: (typeof tokens.items)[number] | null = null;
  for (const t of tokens.items) {
    if (!t.recurring || t.method !== "card") continue;
    if (DEAD_TOKEN_STATES.has(String(t.recurring_details?.status ?? ""))) continue;
    if (!mandate || t.created_at > mandate.created_at) mandate = t;
  }

  if (!mandate) return { cardSaved: false, card: null, activated: false };

  const card: SavedCard | null = mandate.card?.last4
    ? {
        brand: mandate.card.network ?? "Card",
        last4: mandate.card.last4,
        type: mandate.card.type ?? null,
      }
    : null;

  let activated = false;
  if (sub && sub.status !== SubscriptionStatus.ACTIVE) {
    const start = new Date(mandate.created_at * 1000);
    const periodStart = Number.isNaN(start.getTime()) ? new Date() : start;
    await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status: SubscriptionStatus.ACTIVE,
        provider: "razorpay",
        externalId: mandate.id,
        currentPeriodStart: sub.currentPeriodStart ?? periodStart,
      },
    });
    await prisma.subscriptionUsage.upsert({
      where: { companyId },
      create: { companyId, subscriptionId: sub.id, periodStart, periodEnd: addMonths(periodStart, 1) },
      update: {},
    });
    await triggerGeoAutoSeed(companyId);
    activated = true;
    console.log(`[sync-card] ✓ company ${companyId} activated from Razorpay (token ${mandate.id})`);
  }

  return { cardSaved: true, card, activated };
}
