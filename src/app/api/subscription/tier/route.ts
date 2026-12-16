import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSignupTierId, normalizeTier } from "@/lib/subscription/signup-tiers";

/**
 * Switch the workspace between Pay as you go and Enterprise ("free" from older workspaces means Pay as you go).
 * Plans don't change feature access; the choice is recorded on the subscription for
 * billing. Enterprise is recorded as a request: its scope and price are agreed separately.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.companyId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let body: { tier?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!isSignupTierId(body.tier)) {
    return NextResponse.json({ error: "Choose Pay as you go or Enterprise." }, { status: 400 });
  }
  const tier = normalizeTier(body.tier);

  const sub = await prisma.subscription.findUnique({
    where: { companyId: session.companyId },
    select: { id: true, metadata: true },
  });
  if (!sub) {
    return NextResponse.json({ error: "No subscription found for this workspace." }, { status: 404 });
  }

  const previous =
    sub.metadata && typeof sub.metadata === "object" && !Array.isArray(sub.metadata)
      ? (sub.metadata as Record<string, unknown>)
      : {};

  await prisma.subscription.update({
    where: { id: sub.id },
    data: {
      metadata: {
        ...previous,
        signupTier: tier,
        tierChangedAt: new Date().toISOString(),
        ...(tier === "enterprise" ? { enterpriseRequestedAt: new Date().toISOString() } : {}),
      },
    },
  });

  return NextResponse.json({ success: true, tier });
}
