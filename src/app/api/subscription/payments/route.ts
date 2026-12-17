import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { listPaymentHistory } from "@/lib/subscription/razorpay-checkout";

/** Payment history for the signed-in workspace, straight from Razorpay. */
export async function GET() {
  const session = await getSession();
  if (!session?.companyId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  try {
    const payments = await listPaymentHistory(session.companyId);
    return NextResponse.json({ success: true, payments });
  } catch (err) {
    console.error("[subscription/payments]", err);
    return NextResponse.json(
      { error: "Could not load payment history right now." },
      { status: 502 }
    );
  }
}
