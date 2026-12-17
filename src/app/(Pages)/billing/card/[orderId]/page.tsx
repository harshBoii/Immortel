import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getRazorpayClient } from "@/lib/subscription/razorpay-checkout";
import { readRazorpayEnv } from "@/lib/subscription/razorpay-env";
import CardCheckout from "./CardCheckout";

export const dynamic = "force-dynamic";

/** Only same-site paths may be returned to after checkout. */
function safeReturnPath(raw: string | undefined) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/workspace/plan?checkout=success";
}

/**
 * Card-save step: opens Razorpay Checkout for the ₹1 card-mandate order that signup or
 * the plan page created, then sends the customer back to where they came from.
 */
export default async function CardCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ return?: string }>;
}) {
  const { orderId } = await params;
  const { return: returnRaw } = await searchParams;
  const returnPath = safeReturnPath(returnRaw);

  const session = await getSession();
  if (!session?.companyId) redirect("/login");

  const order = await getRazorpayClient()
    .orders.fetch(orderId)
    .catch(() => null);
  const notes = (order?.notes && !Array.isArray(order.notes) ? order.notes : {}) as Record<string, string>;
  if (!order || notes.companyId !== session.companyId || notes.intent !== "card_mandate") notFound();
  if (order.status === "paid") redirect(returnPath);

  const company = await prisma.company.findUnique({
    where: { id: session.companyId },
    select: { name: true, email: true },
  });

  return (
    <CardCheckout
      keyId={readRazorpayEnv("RAZORPAY_KEY_ID")}
      orderId={order.id}
      customerId={(order as { customer_id?: string }).customer_id ?? null}
      amount={Number(order.amount)}
      currency={order.currency}
      notes={notes}
      name={company?.name ?? ""}
      email={company?.email ?? ""}
      returnPath={returnPath}
    />
  );
}
