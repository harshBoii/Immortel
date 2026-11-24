import { prisma } from "@/lib/prisma";
import { companyOr401, csv } from "@/lib/visibility/apiAuth";

export async function GET(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const kind = new URL(request.url).searchParams.get("kind") ?? "leads";
  if (kind === "chats") {
    const s = await prisma.askAiSession.findMany({ where: { companyId: auth.companyId, optedOut: false }, orderBy: { startedAt: "desc" }, take: 5000 });
    return csv(s.map((x) => ({ started: x.startedAt, page: x.pageUrl, country: x.country, score: x.score, stage: x.stage, summary: x.summary, objections: x.objections, competitors: x.competitorsMentioned, unanswered: x.unanswered, next_step: x.nextStep })), "ask-ai-chats.csv");
  }
  const leads = await prisma.lead.findMany({ where: { companyId: auth.companyId, source: "ask_ai_widget" }, orderBy: { intentScore: "desc" } });
  return csv(leads.map((l) => ({ name: l.name, phone: l.phone, email: l.email, stage: l.stage, score: l.intentScore, reasons: Array.isArray(l.scoreReasons) ? (l.scoreReasons as string[]) : [], notes: l.notes, created: l.createdAt })), "ask-ai-leads.csv");
}
