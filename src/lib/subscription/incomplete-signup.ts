import { SubscriptionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * A signup is "incomplete" when the account was created at the last onboarding step but
 * the card was never saved: its subscription is still PENDING (checkout abandoned) or
 * FAILED. Such an email must not be treated as "already registered": whoever signs up
 * with it again finishes that signup, and the password they enter now replaces the old one.
 */
const INCOMPLETE_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.PENDING,
  SubscriptionStatus.FAILED,
];

export async function findIncompleteSignup(emailNormalized: string) {
  const company = await prisma.company.findUnique({
    where: { email: emailNormalized },
    select: {
      id: true,
      subscription: { select: { id: true, status: true } },
    },
  });
  if (!company?.subscription) return null;
  if (!INCOMPLETE_STATUSES.includes(company.subscription.status)) return null;
  return company;
}
