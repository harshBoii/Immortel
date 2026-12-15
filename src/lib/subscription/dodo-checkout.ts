import DodoPayments from "dodopayments";
import { getDodoEnvironment, readDodoEnv } from "@/lib/subscription/dodo-env";

export function getDodoClient() {
  const apiKey = readDodoEnv("DODO_PAYMENTS_API_KEY");
  if (!apiKey) throw new Error("DODO_PAYMENTS_API_KEY is not configured");
  return new DodoPayments({ bearerToken: apiKey, environment: getDodoEnvironment() });
}

/** Dodo types checkout_url as optional; a session without one is unusable to us. */
function requireCheckoutUrl(url: string | null | undefined): string {
  if (!url?.trim()) {
    throw new Error("Dodo returned a checkout session with no checkout_url");
  }
  return url;
}

/**
 * Save the customer's card at signup without charging it. Every tier (Free, Pay as
 * you go, Enterprise) goes through this: it creates a Dodo on-demand subscription with
 * `mandate_only`, so the card is authorised for later usage charges
 * (`POST /subscriptions/{id}/charge`) and nothing is billed now.
 *
 * Needs `DODO_CARD_MANDATE_PRODUCT_ID`: a subscription product in Dodo that has
 * on-demand billing enabled. Activation arrives as `subscription.active` with
 * `intent: "card_mandate"`, and the subscription id is kept as the row's externalId.
 */
export async function createCardMandateCheckoutSession(opts: {
  companyId: string;
  tier: string;
  customerEmail: string;
  customerName: string;
  returnUrl: string;
}) {
  const productId = readDodoEnv("DODO_CARD_MANDATE_PRODUCT_ID");
  if (!productId) {
    throw new Error("DODO_CARD_MANDATE_PRODUCT_ID is not configured");
  }
  const dodo = getDodoClient();

  const session = await dodo.checkoutSessions.create({
    product_cart: [{ product_id: productId, quantity: 1 }],
    subscription_data: { on_demand: { mandate_only: true } },
    customer: {
      email: opts.customerEmail,
      name: opts.customerName,
    },
    metadata: {
      companyId: opts.companyId,
      plan: "FREE",
      tier: opts.tier,
      intent: "card_mandate",
    },
    return_url: opts.returnUrl,
  });

  return requireCheckoutUrl(session.checkout_url);
}

export type PaymentHistoryItem = {
  id: string;
  date: string;
  amountCents: number;
  currency: string;
  status: string;
  description: string;
  invoiceUrl: string | null;
};

const INTENT_LABEL: Record<string, string> = {
  plan_purchase: "Plan purchase",
  addon_purchase: "Add-on",
  card_mandate: "Card saved",
  plan_change: "Plan change",
};

/**
 * Payment history for a workspace, read live from Dodo (we keep no local ledger).
 * Customers are matched by billing email; $0 card authorisations are left out.
 */
export async function listPaymentHistory(customerEmail: string): Promise<PaymentHistoryItem[]> {
  const dodo = getDodoClient();
  const customers = await dodo.customers.list({ email: customerEmail, page_size: 10 });
  const items: PaymentHistoryItem[] = [];

  for (const customer of customers.items) {
    const page = await dodo.payments.list({ customer_id: customer.customer_id, page_size: 100 });
    for (const p of page.items) {
      if (!p.total_amount) continue;
      const intent = (p.metadata as Record<string, string> | undefined)?.intent ?? "";
      items.push({
        id: p.payment_id,
        date: p.created_at,
        amountCents: p.total_amount,
        currency: String(p.currency),
        status: p.status ?? "unknown",
        description: INTENT_LABEL[intent] ?? (p.subscription_id ? "Usage charge" : "Payment"),
        invoiceUrl: p.invoice_url ?? null,
      });
    }
  }

  return items.sort((a, b) => b.date.localeCompare(a.date));
}
