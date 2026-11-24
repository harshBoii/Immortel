import { prisma } from "@/lib/prisma";
import { companyOr401, csv } from "@/lib/visibility/apiAuth";

export async function GET() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const prompts = await prisma.prompt.findMany({ where: { companyId: auth.companyId }, include: { promptSet: true }, orderBy: { createdAt: "asc" } });
  return csv(prompts.map((p) => ({ prompt: p.query, set: p.promptSet?.name ?? "", footer: p.isFooter ? "yes" : "no", active: p.isActive ? "yes" : "no", version: p.currentVersion })), "prompts.csv");
}
