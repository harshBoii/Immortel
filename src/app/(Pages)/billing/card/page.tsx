import { redirect } from "next/navigation";
import { SubscriptionStatus } from "@prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import CardCheckout from "./CardCheckout";

export const dynamic = "force-dynamic";

/** Only same-site paths may be returned to after checkout. */
function safeReturnPath(raw: string | undefined) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/workspace/plan?checkout=success";
}

/**
 * Card-save step after signup (or from the plan page): asks for the mobile number
 * Razorpay requires for recurring cards, opens Razorpay Checkout for a ₹1 card check
 * (refunded), then sends the customer back to where they came from.
 */
export default async function CardCheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ return?: string }>;
}) {
  const { return: returnRaw } = await searchParams;
  const returnPath = safeReturnPath(returnRaw);

  const session = await getSession();
  if (!session?.companyId) redirect("/login");

  const sub = await prisma.subscription.findUnique({
    where: { companyId: session.companyId },
    select: { status: true },
  });
  if (sub?.status === SubscriptionStatus.ACTIVE) redirect(returnPath);

  return <CardCheckout returnPath={returnPath} />;
}
