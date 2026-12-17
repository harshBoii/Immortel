import { NextResponse } from "next/server";
import { SubscriptionStatus } from "@prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { tierFromMetadata } from "@/lib/subscription/get-summary";
import {
  createCardMandateOrder,
  normalizeContact,
  razorpayCustomerIdFromMetadata,
} from "@/lib/subscription/razorpay-checkout";
import { readRazorpayEnv } from "@/lib/subscription/razorpay-env";

/**
 * Creates the ₹1 card-mandate order for the card page once the customer has given the
 * phone number Razorpay requires for recurring cards. Returns what Razorpay Checkout needs.
 */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.companyId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { contact?: unknown };
  const contact = typeof body.contact === "string" ? normalizeContact(body.contact) : null;
  if (!contact) {
    return NextResponse.json(
      { error: "Enter a valid mobile number (10 digits, or with a + country code)." },
      { status: 400 }
    );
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
    return NextResponse.json({ error: "A card is already saved.", alreadySaved: true }, { status: 409 });
  }

  try {
    const order = await createCardMandateOrder({
      companyId: company.id,
      tier: tierFromMetadata(company.subscription?.metadata),
      customerEmail: company.email,
      customerName: company.name,
      contact,
      existingCustomerId: razorpayCustomerIdFromMetadata(company.subscription?.metadata),
    });
    return NextResponse.json({
      ...order,
      keyId: readRazorpayEnv("RAZORPAY_KEY_ID"),
      name: company.name,
      email: company.email,
      contact,
    });
  } catch (err) {
    console.error("[subscription/card-order]", err);
    const description =
      (err as { error?: { description?: string } })?.error?.description ?? null;
    return NextResponse.json(
      { error: description ?? "Could not open the card form. Please try again." },
      { status: 502 }
    );
  }
}
