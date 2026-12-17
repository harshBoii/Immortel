import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { deleteAuthCookie, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getRazorpayClient,
  razorpayCustomerIdFromMetadata,
} from "@/lib/subscription/razorpay-checkout";

/**
 * Permanently delete the signed-in workspace and everything stored for it (every table
 * that belongs to a company cascades from it). The customer confirms by typing the
 * account email, plus the password when one is set. The saved Razorpay card is removed
 * first so it can never be charged again.
 */
export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const b = await request.json().catch(() => ({}));
  const company = await prisma.company.findUnique({
    where: { id: session.companyId },
    select: {
      id: true,
      email: true,
      password: true,
      subscription: { select: { provider: true, externalId: true, metadata: true } },
    },
  });
  if (!company) return NextResponse.json({ error: "Account not found" }, { status: 404 });

  const typed = typeof b.confirmEmail === "string" ? b.confirmEmail.trim().toLowerCase() : "";
  if (!company.email || typed !== company.email.toLowerCase()) {
    return NextResponse.json({ error: "Type your account email exactly to confirm." }, { status: 400 });
  }
  if (company.password) {
    const ok = typeof b.password === "string" && (await bcrypt.compare(b.password, company.password));
    if (!ok) return NextResponse.json({ error: "Your password is wrong." }, { status: 401 });
  }

  // Stop future charges: remove the saved card at Razorpay. Not fatal if it fails.
  const sub = company.subscription;
  const customerId = razorpayCustomerIdFromMetadata(sub?.metadata);
  if (sub?.provider === "razorpay" && customerId && sub.externalId?.startsWith("token_")) {
    await getRazorpayClient()
      .customers.deleteToken(customerId, sub.externalId)
      .catch((err) => console.warn(`[account/delete] could not remove card for ${company.id}:`, err));
  }

  try {
    await prisma.company.delete({ where: { id: company.id } });
  } catch (err) {
    console.error(`[account/delete] company ${company.id}:`, err);
    return NextResponse.json(
      { error: "We couldn't delete this account. Please contact support." },
      { status: 500 }
    );
  }

  await deleteAuthCookie();
  console.log(`[account/delete] ✓ company ${company.id} deleted`);
  return NextResponse.json({ ok: true });
}
