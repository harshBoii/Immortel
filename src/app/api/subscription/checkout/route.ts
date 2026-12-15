import { NextResponse } from "next/server";
import { SubscriptionStatus } from "@prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createCardMandateCheckoutSession } from "@/lib/subscription/dodo-checkout";
import { tierFromMetadata } from "@/lib/subscription/get-summary";
import { getSubscriptionFieldsForPlan } from "@/lib/subscription/plans";
import { syncCardFromDodo } from "@/lib/subscription/sync-card";

/**
 * Save a card from inside the workspace: used when signup's card checkout was abandoned
 * or failed. Opens the same $0 Dodo mandate checkout as signup; the subscription.active
 * webhook then activates the workspace.
 */
export async function POST() {
  const session = await getSession();
  if (!session?.companyId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const company = await prisma.company.findUnique({
    where: { id: session.companyId },
    select: {
      id: true,
      name: true,
      email: true,
      subscription: { select: { status: true, metadata: true } },
    },
  });
  if (!company) {
    return NextResponse.json({ error: "Company not found" }, { status: 404 });
  }
  if (!company.email) {
    return NextResponse.json(
      { error: "This workspace has no billing email. Please contact support." },
      { status: 400 }
    );
  }
  if (company.subscription?.status === SubscriptionStatus.ACTIVE) {
    return NextResponse.json({ error: "A card is already saved." }, { status: 409 });
  }

  // Dodo may already hold a card whose webhook never reached us: use it rather than
  // asking for (and creating) a second one.
  try {
    const existing = await syncCardFromDodo(company.id, company.email);
    if (existing.cardSaved) {
      return NextResponse.json({ error: "A card is already saved.", alreadySaved: true }, { status: 409 });
    }
  } catch (err) {
    console.warn("[subscription/checkout] card pre-check failed:", err);
  }

  const tier = tierFromMetadata(company.subscription?.metadata);

  await prisma.subscription.upsert({
    where: { companyId: company.id },
    create: {
      companyId: company.id,
      ...getSubscriptionFieldsForPlan("FREE"),
      status: SubscriptionStatus.PENDING,
      provider: "dodopayments",
      metadata: { signupTier: tier },
    },
    update: { status: SubscriptionStatus.PENDING, provider: "dodopayments" },
  });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? "";
  try {
    const checkoutUrl = await createCardMandateCheckoutSession({
      companyId: company.id,
      tier,
      customerEmail: company.email,
      customerName: company.name,
      returnUrl: `${appUrl}/workspace/plan?checkout=success`,
    });
    return NextResponse.json({ checkoutUrl });
  } catch (err) {
    console.error("[subscription/checkout] card checkout", err);
    return NextResponse.json(
      { error: "Payment configuration is incomplete. Please contact support." },
      { status: 500 }
    );
  }
}
