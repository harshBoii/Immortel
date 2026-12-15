import { SubscriptionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getDodoClient } from "@/lib/subscription/dodo-checkout";
import { triggerGeoAutoSeed } from "@/lib/subscription/trigger-geo-auto-seed";

export type SavedCard = { brand: string; last4: string; type: string | null };

export type CardStatus = {
  cardSaved: boolean;
  card: SavedCard | null;
  /** True when this call found the card at Dodo and activated the workspace. */
  activated: boolean;
};

function addMonths(date: Date, months: number) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

/**
 * Ask Dodo directly whether this workspace has a saved card (an active on-demand
 * "card_mandate" subscription tagged with its companyId), instead of relying only on
 * the webhook. If Dodo has one and our row is not ACTIVE yet, activate it here, exactly
 * as the subscription.active webhook would.
 */
export async function syncCardFromDodo(companyId: string, email: string): Promise<CardStatus> {
  const dodo = getDodoClient();
  const customers = await dodo.customers.list({ email, page_size: 10 });

  let mandate: { id: string; createdAt: string; paymentMethodId: string | null; customerId: string } | null = null;
  for (const customer of customers.items) {
    const subs = await dodo.subscriptions.list({ customer_id: customer.customer_id, status: "active", page_size: 50 });
    for (const s of subs.items) {
      const meta = (s.metadata ?? {}) as Record<string, string>;
      if (meta.companyId !== companyId || meta.intent !== "card_mandate") continue;
      if (!mandate || s.created_at > mandate.createdAt) {
        mandate = {
          id: s.subscription_id,
          createdAt: s.created_at,
          paymentMethodId: (s as { payment_method_id?: string | null }).payment_method_id ?? null,
          customerId: customer.customer_id,
        };
      }
    }
  }

  if (!mandate) return { cardSaved: false, card: null, activated: false };

  let card: SavedCard | null = null;
  try {
    const methods = await dodo.customers.retrievePaymentMethods(mandate.customerId);
    const pm =
      methods.items.find((m) => m.payment_method_id === mandate!.paymentMethodId) ?? methods.items[0];
    if (pm?.card?.last4_digits) {
      card = {
        brand: pm.card.card_network ?? "Card",
        last4: pm.card.last4_digits,
        type: pm.payment_method_type ?? null,
      };
    }
  } catch (err) {
    console.warn("[sync-card] could not read payment methods:", err);
  }

  const sub = await prisma.subscription.findUnique({
    where: { companyId },
    select: { id: true, status: true, currentPeriodStart: true },
  });

  let activated = false;
  if (sub && sub.status !== SubscriptionStatus.ACTIVE) {
    const start = new Date(mandate.createdAt);
    const periodStart = Number.isNaN(start.getTime()) ? new Date() : start;
    await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status: SubscriptionStatus.ACTIVE,
        provider: "dodopayments",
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
    console.log(`[sync-card] ✓ company ${companyId} activated from Dodo (sub ${mandate.id})`);
  }

  return { cardSaved: true, card, activated };
}
