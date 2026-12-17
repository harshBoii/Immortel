import Razorpay from "razorpay";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { readRazorpayEnv } from "@/lib/subscription/razorpay-env";

/** All billing is in Indian rupees; amounts are in paise. */
export const BILLING_CURRENCY = "INR";

/**
 * Razorpay cannot save a card for later charges without a real payment, so the card
 * check is the smallest amount it accepts (₹1). The webhook refunds it as soon as it
 * is captured.
 */
export const CARD_MANDATE_AMOUNT = 100;

/** Highest single usage charge the saved card allows without the customer re-approving (₹15,000, the RBI limit). */
const CARD_MANDATE_MAX_AMOUNT = 1_500_000;

const CARD_MANDATE_YEARS = 10;

export function getRazorpayClient() {
  const keyId = readRazorpayEnv("RAZORPAY_KEY_ID");
  const keySecret = readRazorpayEnv("RAZORPAY_KEY_SECRET");
  if (!keyId || !keySecret) {
    throw new Error("RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not configured");
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

/**
 * Every Razorpay order for a workspace carries this receipt, which is how payment history
 * finds them (Razorpay has no "payments by customer" lookup). Any future charge code must
 * use it too.
 */
export function companyReceipt(companyId: string) {
  return `co_${companyId}`.slice(0, 40);
}

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonObject) : {};
}

/** The Razorpay customer id saved on the workspace's subscription row, if any. */
export function razorpayCustomerIdFromMetadata(metadata: unknown): string | null {
  const id = asObject(metadata).razorpayCustomerId;
  return typeof id === "string" && id ? id : null;
}

async function rememberCustomerId(companyId: string, customerId: string) {
  const sub = await prisma.subscription.findUnique({
    where: { companyId },
    select: { id: true, metadata: true },
  });
  if (!sub) return;
  const meta = asObject(sub.metadata);
  if (meta.razorpayCustomerId === customerId) return;
  await prisma.subscription.update({
    where: { id: sub.id },
    data: { metadata: { ...meta, razorpayCustomerId: customerId } as Prisma.InputJsonObject },
  });
}

/**
 * Save the customer's card at signup for later usage charges. Every tier (Free, Pay as
 * you go, Enterprise) goes through this: it creates a ₹1 card-recurring order in Razorpay
 * (`frequency: as_presented`, so later usage charges can be any amount up to the cap),
 * refunded by the webhook once captured.
 *
 * Returns the URL of our own card page, which opens Razorpay Checkout for the order and
 * sends the customer to `returnUrl` afterwards. Activation arrives as `payment.captured`
 * with `notes.intent: "card_mandate"`, and the card token id is kept as the row's externalId.
 */
export async function createCardMandateCheckoutSession(opts: {
  companyId: string;
  tier: string;
  customerEmail: string;
  customerName: string;
  returnUrl: string;
}) {
  const rzp = getRazorpayClient();

  const customer = await rzp.customers.create({
    name: opts.customerName,
    email: opts.customerEmail,
    // Reuse the customer Razorpay already has for these details instead of failing.
    fail_existing: 0,
  });
  await rememberCustomerId(opts.companyId, customer.id);

  const order = await rzp.orders.create({
    amount: CARD_MANDATE_AMOUNT,
    currency: BILLING_CURRENCY,
    receipt: companyReceipt(opts.companyId),
    method: "card",
    customer_id: customer.id,
    token: {
      max_amount: CARD_MANDATE_MAX_AMOUNT,
      expire_at: Math.floor(Date.now() / 1000) + CARD_MANDATE_YEARS * 365 * 24 * 60 * 60,
      frequency: "as_presented",
    },
    notes: {
      companyId: opts.companyId,
      plan: "FREE",
      tier: opts.tier,
      intent: "card_mandate",
    },
  } as Parameters<typeof rzp.orders.create>[0]);

  const ret = new URL(opts.returnUrl);
  const returnPath = `${ret.pathname}${ret.search}`;
  return `${ret.origin}/billing/card/${encodeURIComponent(order.id)}?return=${encodeURIComponent(returnPath)}`;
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

/** Razorpay payment statuses, in the words the plan page already shows. */
const STATUS: Record<string, string> = {
  captured: "succeeded",
  authorized: "processing",
  created: "processing",
  failed: "failed",
  refunded: "refunded",
};

/**
 * Payment history for a workspace, read live from Razorpay (we keep no local ledger).
 * Orders are matched by the workspace receipt; the refunded ₹1 card checks are left out.
 */
export async function listPaymentHistory(companyId: string): Promise<PaymentHistoryItem[]> {
  const rzp = getRazorpayClient();
  const orders = await rzp.orders.all({ receipt: companyReceipt(companyId), count: 100 });
  const items: PaymentHistoryItem[] = [];

  for (const order of orders.items) {
    const notes = asObject(order.notes) as Record<string, string>;
    if (notes.intent === "card_mandate" || !order.attempts) continue;
    const payments = await rzp.orders.fetchPayments(order.id);
    for (const p of payments.items) {
      if (!p.amount) continue;
      items.push({
        id: p.id,
        date: new Date(p.created_at * 1000).toISOString(),
        amountCents: Number(p.amount),
        currency: String(p.currency),
        status: STATUS[p.status] ?? p.status ?? "unknown",
        description: INTENT_LABEL[notes.intent ?? ""] ?? "Usage charge",
        invoiceUrl: null,
      });
    }
  }

  return items.sort((a, b) => b.date.localeCompare(a.date));
}
