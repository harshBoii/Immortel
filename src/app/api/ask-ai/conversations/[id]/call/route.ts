import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";

/**
 * "Call with Immortel AI": hands the lead to the Calls module with the chat summary as context.
 * It does not dial automatically — it prepares the lead (notes, follow-up) and opens Calls → Leads,
 * where the existing AI-call action is used.
 */
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  const s = await prisma.askAiSession.findFirst({ where: { id, companyId: auth.companyId } });
  if (!s) return bad("Not found", 404);
  if (!s.leadId) return bad("This visitor hasn't shared contact details");
  const lead = await prisma.lead.findUnique({ where: { id: s.leadId } });
  if (!lead) return bad("Lead not found", 404);
  if (!lead.phone) return bad("This lead has no phone number; reply by email instead");
  const context = `Ask AI chat (${s.startedAt.toISOString().slice(0, 10)}): ${s.summary ?? "no summary yet"}${s.nextStep ? `\nSuggested next step: ${s.nextStep}` : ""}`;
  await prisma.lead.update({
    where: { id: lead.id },
    data: { notes: [context, lead.notes].filter(Boolean).join("\n\n").slice(0, 4000), questionsToAsk: s.objections.slice(0, 5).map((o) => `Address: ${o}`) },
  });
  await prisma.followUp.create({
    data: { companyId: auth.companyId, leadId: lead.id, reason: "OTHER", customReason: "AI call from Ask AI chat", dueAt: new Date(), priority: "HIGH" },
  });
  return NextResponse.json({ ok: true, leadId: lead.id, next: `/calls/leads?leadId=${lead.id}` });
}
