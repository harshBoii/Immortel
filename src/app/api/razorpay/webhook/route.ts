import { after, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { prisma } from "@/lib/prisma";
import { SubscriptionStatus, type Prisma } from "@prisma/client";
import { activateDealifyPlan } from "@/lib/subscription/activate-dealify";
import {
  ADD_ON_CONFIG,
  getSubscriptionFieldsForPlan,
  isAddOnId,
  isDealifyPlan,
  isPlanId,
  isStackableAddOn,
} from "@/lib/subscription/plans";
import { triggerGeoAutoSeed } from "@/lib/subscription/trigger-geo-auto-seed";
import { readRazorpayEnv } from "@/lib/subscription/razorpay-env";
import { getRazorpayClient } from "@/lib/subscription/razorpay-checkout";

/**
 * Razorpay events are translated into the provider-neutral events below, which the
 * billing logic in processEvent acts on:
 *  - card mandate payment captured  → subscription.active (and the ₹1 check is refunded);
 *    authorized only → captured, so the captured event follows
 *  - card mandate payment failed    → subscription.failed
 *  - recurring card token cancelled / paused / rejected → subscription.cancelled / on_hold / failed
 *  - any other payment captured     → payment.succeeded; failed → payment.failed
 */
type NormalizedEvent = {
  type: string;
  data: {
    subscription_id?: string;
    payment_id?: string;
    status?: string;
    metadata?: Record<string, string>;
    created_at?: string;
    customer?: { email?: string };
    total_amount?: number;
  };
};

const EVENT_STATUS_MAP: Record<string, SubscriptionStatus> = {
  "subscription.active": SubscriptionStatus.ACTIVE,
  "subscription.renewed": SubscriptionStatus.ACTIVE,
  "subscription.plan_changed": SubscriptionStatus.ACTIVE,
  "subscription.on_hold": SubscriptionStatus.ON_HOLD,
  "subscription.cancelled": SubscriptionStatus.CANCELLED,
  "subscription.failed": SubscriptionStatus.FAILED,
  "subscription.expired": SubscriptionStatus.EXPIRED,
};

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  const secret = readRazorpayEnv("RAZORPAY_WEBHOOK_SECRET");

  let verified = false;
  try {
    verified = Boolean(secret && signature && Razorpay.validateWebhookSignature(rawBody, signature, secret));
  } catch (err) {
    console.error("[razorpay/webhook] signature check error:", err);
  }
  if (!verified) {
    console.error("[razorpay/webhook] signature verification failed");
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: RazorpayWebhook;
  try {
    payload = JSON.parse(rawBody) as RazorpayWebhook;
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const webhookId = req.headers.get("x-razorpay-event-id") ?? "";
  // Answer Razorpay at once, but keep the function alive until the work is done:
  // a bare promise left running after the response is frozen on Vercel and never finishes.
  after(async () => {
    try {
      for (const event of await translateEvent(payload)) await processEvent(event, webhookId);
    } catch (err) {
      console.error("[razorpay/webhook] processing error:", err);
    }
  });

  return NextResponse.json({ received: true });
}

type RazorpayPaymentEntity = {
  id: string;
  amount: number;
  status: string;
  order_id?: string | null;
  token_id?: string | null;
  customer_id?: string | null;
  email?: string | null;
  notes?: Record<string, string> | unknown[];
  created_at: number;
};

type RazorpayTokenEntity = { id: string; customer_id?: string | null };

type RazorpayWebhook = {
  event: string;
  created_at?: number;
  payload: {
    payment?: { entity: RazorpayPaymentEntity };
    token?: { entity: RazorpayTokenEntity };
  };
};

const TOKEN_EVENT_MAP: Record<string, string> = {
  "token.cancelled": "subscription.cancelled",
  "token.paused": "subscription.on_hold",
  "token.rejected": "subscription.failed",
};

function toIso(unixSeconds?: number) {
  return new Date((unixSeconds ?? Date.now() / 1000) * 1000).toISOString();
}

/** Payment notes, falling back to the order's when checkout did not copy them. */
async function paymentNotes(p: RazorpayPaymentEntity): Promise<Record<string, string>> {
  const own = p.notes && !Array.isArray(p.notes) ? (p.notes as Record<string, string>) : {};
  if (own.companyId || !p.order_id) return own;
  try {
    const order = await getRazorpayClient().orders.fetch(p.order_id);
    const notes = order.notes && !Array.isArray(order.notes) ? order.notes : {};
    return { ...(notes as Record<string, string>), ...own };
  } catch (err) {
    console.warn(`[razorpay/webhook] could not read order ${p.order_id}:`, err);
    return own;
  }
}

async function translateEvent(payload: RazorpayWebhook): Promise<NormalizedEvent[]> {
  const kind = payload.event;

  if (TOKEN_EVENT_MAP[kind]) {
    const token = payload.payload.token?.entity;
    if (!token?.id) return [];
    const sub = await prisma.subscription.findFirst({
      where: { externalId: token.id },
      select: { companyId: true },
    });
    if (!sub) {
      console.log(`[razorpay/webhook] ${kind} for unknown token ${token.id}`);
      return [];
    }
    return [
      {
        type: TOKEN_EVENT_MAP[kind],
        data: {
          subscription_id: token.id,
          metadata: { companyId: sub.companyId, intent: "card_mandate" },
          created_at: toIso(payload.created_at),
        },
      },
    ];
  }

  const p = payload.payload.payment?.entity;
  if (!p || !kind.startsWith("payment.")) {
    console.log(`[razorpay/webhook] ignoring event type: ${kind}`);
    return [];
  }

  const notes = await paymentNotes(p);
  const base = {
    payment_id: p.id,
    metadata: notes,
    created_at: toIso(p.created_at),
    customer: { email: p.email ?? undefined },
  };

  if (notes.intent === "card_mandate") {
    if (kind === "payment.failed") {
      return [{ type: "subscription.failed", data: { ...base, subscription_id: p.token_id ?? undefined } }];
    }
    if (kind === "payment.authorized" && p.status === "authorized") {
      // Accounts without auto-capture: capture so the token is kept; the
      // payment.captured event that follows refunds it.
      await getRazorpayClient()
        .payments.capture(p.id, p.amount, "INR")
        .catch((err) => console.warn(`[razorpay/webhook] capture ${p.id} failed:`, err));
    }
    if (kind === "payment.captured") {
      await getRazorpayClient()
        .payments.refund(p.id, { amount: p.amount, speed: "normal", notes: { reason: "card check" } })
        .then(() => console.log(`[razorpay/webhook] ✓ refunded card check ${p.id}`))
        .catch((err) => console.warn(`[razorpay/webhook] refund ${p.id} failed:`, err));
    }
    // Activate once, on capture: authorized and captured arrive together, and the
    // capture above guarantees a captured event follows on manual-capture accounts.
    if (kind === "payment.captured") {
      return [{ type: "subscription.active", data: { ...base, subscription_id: p.token_id ?? undefined } }];
    }
    return [];
  }

  if (kind === "payment.captured") {
    return [{ type: "payment.succeeded", data: { ...base, total_amount: p.amount } }];
  }
  if (kind === "payment.failed") {
    return [{ type: "payment.failed", data: base }];
  }
  console.log(`[razorpay/webhook] ignoring event type: ${kind}`);
  return [];
}

async function processEvent(event: NormalizedEvent, webhookId: string) {
  const { type, data } = event;

  // Any real charge (above $0) makes the workspace Premium. Runs before the intent
  // branches so it applies to plan purchases, add-ons and future usage charges alike.
  if (type === "payment.succeeded" && (data.total_amount ?? 0) > 0) {
    await markPremium({
      companyId: data.metadata?.companyId,
      customerEmail: data.customer?.email,
      paidAt: data.created_at,
    }).catch((err) => console.error("[razorpay/webhook] markPremium failed:", err));
  }

  // Dealify plans are sold as a one-time charge, so their activation arrives as
  // payment.succeeded rather than any subscription.* event.
  if (data.metadata?.intent === "plan_purchase") {
    await processPlanPurchaseEvent({
      type,
      companyId: data.metadata?.companyId,
      customerEmail: data.customer?.email,
      planRaw: data.metadata?.plan,
      paymentId: data.payment_id,
      createdAt: data.created_at,
      webhookId,
    });
    return;
  }

  if (!EVENT_STATUS_MAP[type]) {
    console.log(`[razorpay/webhook] ignoring event type: ${type}`);
    return;
  }

  const newStatus = EVENT_STATUS_MAP[type];
  const subscriptionId = data.subscription_id;
  const companyId = data.metadata?.companyId;
  const planRaw = data.metadata?.plan;
  const planFields =
    typeof planRaw === "string" && isPlanId(planRaw)
      ? getSubscriptionFieldsForPlan(planRaw)
      : {};

  let company: {
    id: string;
    subscription: { id: string; status: SubscriptionStatus } | null;
  } | null = null;

  if (companyId) {
    company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        subscription: { select: { id: true, status: true } },
      },
    });
  }

  if (!company && data.customer?.email) {
    company = await prisma.company.findUnique({
      where: { email: data.customer.email },
      select: {
        id: true,
        subscription: { select: { id: true, status: true } },
      },
    });
  }

  if (!company) {
    console.warn(
      `[razorpay/webhook] no company found for event ${type} | ` +
        `companyId=${companyId} | webhookId=${webhookId}`
    );
    return;
  }

  // Add-on events layer usage onto an existing plan — they must never touch the
  // subscription's plan or quota fields, so they are handled entirely separately.
  if (data.metadata?.intent === "addon_purchase") {
    await processAddOnEvent({
      type,
      companyId: company.id,
      subscriptionRowId: company.subscription?.id ?? null,
      addOnRaw: data.metadata?.addOnType,
      quantityRaw: data.metadata?.quantity,
      externalId: subscriptionId,
      webhookId,
    });
    return;
  }

  const isActivation = type === "subscription.active";
  const isPlanChange = type === "subscription.plan_changed";
  const periodStart =
    isActivation && data.created_at ? new Date(data.created_at) : undefined;

  const statusUnchanged =
    company.subscription?.status === newStatus && type !== "subscription.renewed";

  const shouldSyncSubscription =
    !statusUnchanged ||
    isPlanChange ||
    Object.keys(planFields).length > 0;

  if (shouldSyncSubscription) {
    const subscription = await prisma.subscription.upsert({
      where: { companyId: company.id },
      create: {
        companyId: company.id,
        status: newStatus,
        provider: "razorpay",
        externalId: subscriptionId ?? null,
        ...planFields,
        ...(periodStart ? { currentPeriodStart: periodStart } : {}),
      },
      update: {
        status: newStatus,
        provider: "razorpay",
        externalId: subscriptionId ?? undefined,
        ...(Object.keys(planFields).length > 0 ? planFields : {}),
        ...(periodStart ? { currentPeriodStart: periodStart } : {}),
      },
    });

    if (isActivation) {
      const start = periodStart ?? subscription.currentPeriodStart ?? new Date();
      const end = addMonths(start, 1);

      await prisma.subscriptionUsage.upsert({
        where: { companyId: company.id },
        create: {
          companyId: company.id,
          subscriptionId: subscription.id,
          periodStart: start,
          periodEnd: end,
        },
        update: {},
      });
    }

    console.log(
      `[razorpay/webhook] ✓ company ${company.id} → ${newStatus} ` +
        `(event: ${type}, sub: ${subscriptionId}, plan: ${planRaw ?? "—"})`
    );
  } else if (isActivation) {
    const subscription = await prisma.subscription.findUnique({
      where: { companyId: company.id },
      select: { id: true, currentPeriodStart: true },
    });
    if (subscription) {
      const start = periodStart ?? subscription.currentPeriodStart ?? new Date();
      const end = addMonths(start, 1);
      await prisma.subscriptionUsage.upsert({
        where: { companyId: company.id },
        create: {
          companyId: company.id,
          subscriptionId: subscription.id,
          periodStart: start,
          periodEnd: end,
        },
        update: {},
      });
    }
    console.log(
      `[razorpay/webhook] status already ${newStatus} for company ${company.id} — ensured usage row`
    );
  } else {
    console.log(
      `[razorpay/webhook] status already ${newStatus} for company ${company.id} — skipping`
    );
  }

  // Only a real transition to ACTIVE seeds; the plan page may already have activated
  // the workspace by asking Razorpay directly (see sync-card), and seeding twice is wasteful.
  const isNewSignup =
    isActivation &&
    data.metadata?.intent !== "plan_change" &&
    company.subscription?.status !== SubscriptionStatus.ACTIVE;

  if (isNewSignup) {
    await triggerGeoAutoSeed(company.id);
  }
}

const PLAN_PURCHASE_FAILURE_EVENTS = new Set([
  "payment.failed",
  "payment.cancelled",
]);

async function processPlanPurchaseEvent(opts: {
  type: string;
  companyId?: string;
  customerEmail?: string;
  planRaw?: string;
  paymentId?: string;
  createdAt?: string;
  webhookId: string;
}) {
  const { type, planRaw, paymentId, webhookId } = opts;

  if (type !== "payment.succeeded" && !PLAN_PURCHASE_FAILURE_EVENTS.has(type)) {
    console.log(`[razorpay/webhook] ignoring plan-purchase event type: ${type}`);
    return;
  }

  let company: { id: string } | null = null;
  if (opts.companyId) {
    company = await prisma.company.findUnique({
      where: { id: opts.companyId },
      select: { id: true },
    });
  }
  if (!company && opts.customerEmail) {
    company = await prisma.company.findUnique({
      where: { email: opts.customerEmail },
      select: { id: true },
    });
  }

  if (!company) {
    console.warn(
      `[razorpay/webhook] no company for plan-purchase ${type} | ` +
        `companyId=${opts.companyId} | webhookId=${webhookId}`
    );
    return;
  }

  if (PLAN_PURCHASE_FAILURE_EVENTS.has(type)) {
    // Leave the row PENDING rather than ACTIVE so no quota is ever granted.
    await prisma.subscription.updateMany({
      where: { companyId: company.id, status: SubscriptionStatus.PENDING },
      data: { status: SubscriptionStatus.FAILED },
    });
    console.log(`[razorpay/webhook] ✓ plan purchase ${type} for company ${company.id}`);
    return;
  }

  if (!planRaw || !isPlanId(planRaw) || !isDealifyPlan(planRaw)) {
    console.warn(
      `[razorpay/webhook] plan-purchase with unusable plan=${planRaw} | webhookId=${webhookId}`
    );
    return;
  }

  const startedAt = opts.createdAt ? new Date(opts.createdAt) : new Date();

  await activateDealifyPlan({
    companyId: company.id,
    plan: planRaw,
    provider: "razorpay",
    externalId: paymentId ?? null,
    metadata: { purchasedPaymentId: paymentId ?? null },
    startedAt: Number.isNaN(startedAt.getTime()) ? new Date() : startedAt,
  });

  await triggerGeoAutoSeed(company.id);

  console.log(
    `[razorpay/webhook] ✓ plan ${planRaw} purchased and activated for company ${company.id}`
  );
}

const ADD_ON_ACTIVE_EVENTS = new Set([
  "subscription.active",
  "subscription.renewed",
]);

const ADD_ON_INACTIVE_EVENTS = new Set([
  "subscription.cancelled",
  "subscription.expired",
  "subscription.failed",
]);

async function processAddOnEvent(opts: {
  type: string;
  companyId: string;
  subscriptionRowId: string | null;
  addOnRaw?: string;
  quantityRaw?: string;
  externalId?: string;
  webhookId: string;
}) {
  const { type, companyId, subscriptionRowId, addOnRaw, externalId, webhookId } = opts;

  if (!addOnRaw || !isAddOnId(addOnRaw)) {
    console.warn(
      `[razorpay/webhook] add-on event with unknown addOnType=${addOnRaw} | webhookId=${webhookId}`
    );
    return;
  }

  if (!subscriptionRowId) {
    console.warn(
      `[razorpay/webhook] add-on event for company ${companyId} with no subscription row`
    );
    return;
  }

  const addOn = addOnRaw;
  const parsedQty = Number.parseInt(opts.quantityRaw ?? "1", 10);
  const quantity =
    Number.isFinite(parsedQty) && parsedQty > 0 && isStackableAddOn(addOn)
      ? parsedQty
      : 1;

  if (ADD_ON_INACTIVE_EVENTS.has(type)) {
    await prisma.subscriptionAddOn.updateMany({
      where: { subscriptionId: subscriptionRowId, addOnType: addOn, isActive: true },
      data: { isActive: false, cancelledAt: new Date() },
    });
    console.log(`[razorpay/webhook] ✓ deactivated add-on ${addOn} for company ${companyId}`);
    return;
  }

  if (!ADD_ON_ACTIVE_EVENTS.has(type)) {
    console.log(`[razorpay/webhook] ignoring add-on event type: ${type}`);
    return;
  }

  const config = ADD_ON_CONFIG[addOn];

  // A renewal must not keep stacking quantity, so only a fresh activation increments.
  const existing = await prisma.subscriptionAddOn.findUnique({
    where: { subscriptionId_addOnType: { subscriptionId: subscriptionRowId, addOnType: addOn } },
    select: { id: true, isActive: true, quantity: true },
  });

  const nextQuantity =
    existing?.isActive && type === "subscription.active" && isStackableAddOn(addOn)
      ? existing.quantity + quantity
      : quantity;

  await prisma.subscriptionAddOn.upsert({
    where: {
      subscriptionId_addOnType: { subscriptionId: subscriptionRowId, addOnType: addOn },
    },
    create: {
      subscriptionId: subscriptionRowId,
      addOnType: addOn,
      priceAmount: config.priceAmount,
      quantity: nextQuantity,
      externalId: externalId ?? null,
      isActive: true,
    },
    update: {
      priceAmount: config.priceAmount,
      quantity: nextQuantity,
      externalId: externalId ?? undefined,
      isActive: true,
      cancelledAt: null,
    },
  });

  console.log(
    `[razorpay/webhook] ✓ add-on ${addOn} ×${nextQuantity} active for company ${companyId}`
  );
}

async function markPremium(opts: {
  companyId?: string;
  customerEmail?: string;
  paidAt?: string;
}) {
  const company =
    (opts.companyId
      ? await prisma.company.findUnique({ where: { id: opts.companyId }, select: { id: true } })
      : null) ??
    (opts.customerEmail
      ? await prisma.company.findUnique({
          where: { email: opts.customerEmail.toLowerCase() },
          select: { id: true },
        })
      : null);
  if (!company) return;

  const sub = await prisma.subscription.findUnique({
    where: { companyId: company.id },
    select: { id: true, metadata: true },
  });
  if (!sub) return;

  const meta =
    sub.metadata && typeof sub.metadata === "object" && !Array.isArray(sub.metadata)
      ? (sub.metadata as Record<string, unknown>)
      : {};
  if (typeof meta.premiumSince === "string") return;

  const paidAt = opts.paidAt ? new Date(opts.paidAt) : new Date();
  await prisma.subscription.update({
    where: { id: sub.id },
    data: {
      metadata: {
        ...meta,
        premiumSince: (Number.isNaN(paidAt.getTime()) ? new Date() : paidAt).toISOString(),
      } as Prisma.InputJsonObject,
    },
  });
  console.log(`[razorpay/webhook] ✓ company ${company.id} is now Premium`);
}
