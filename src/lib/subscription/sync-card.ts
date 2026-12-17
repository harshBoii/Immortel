import { SubscriptionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  companyReceipt,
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
  // Saved with the previous provider: nothing at Razorpay to read, keep the row as it is.
  if (!customerId && sub?.status === SubscriptionStatus.ACTIVE) {
    return { cardSaved: true, card: null, activated: false };
  }

  const rzp = getRazorpayClient();
  const tokens = customerId ? await rzp.customers.fetchTokens(customerId) : { items: [] as never[] };

  let token: (typeof tokens.items)[number] | null = null;
  for (const t of tokens.items) {
    if (t.method !== "card" || t.recurring === false) continue;
    if (DEAD_TOKEN_STATES.has(String(t.recurring_details?.status ?? t.status ?? ""))) continue;
    if (!token || t.created_at > token.created_at) token = t;
  }

  let mandate: { id: string; createdAt: number } | null = token
    ? { id: token.id, createdAt: token.created_at }
    : null;

  // Fallback: a paid ₹1 card-mandate order for this workspace also means the card is saved.
  if (!mandate) {
    const orders = await rzp.orders.all({ receipt: companyReceipt(companyId), count: 50 });
    for (const o of orders.items) {
      const notes = (o.notes && !Array.isArray(o.notes) ? o.notes : {}) as Record<string, string>;
      if (o.status !== "paid" || notes.intent !== "card_mandate" || notes.companyId !== companyId) continue;
      const payments = await rzp.orders.fetchPayments(o.id);
      const paid = payments.items.find((p) => p.status === "captured" || p.status === "refunded");
      if (paid && (!mandate || o.created_at > mandate.createdAt)) {
        mandate = { id: paid.token_id ?? paid.id, createdAt: o.created_at };
        token = tokens.items.find((t) => t.id === paid.token_id) ?? token;
      }
    }
  }

  if (!mandate) return { cardSaved: false, card: null, activated: false };

  const card: SavedCard | null = token?.card?.last4
    ? {
        brand: token.card.network ?? "Card",
        last4: token.card.last4,
        type: token.card.type ?? null,
      }
    : null;

  let activated = false;
  if (sub && sub.status !== SubscriptionStatus.ACTIVE) {
    const start = new Date(mandate.createdAt * 1000);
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
