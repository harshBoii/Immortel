import { prisma } from "@/lib/prisma";
import { decryptJson } from "@/lib/askai/crypto";
import { WebflowClient } from "./client";

export async function getWebflow(companyId: string) {
  const conn = await prisma.cmsConnection.findUnique({ where: { companyId_provider: { companyId, provider: "WEBFLOW" } } });
  if (!conn || conn.status !== "active" || !conn.tokenEnc) return null;
  const { token } = decryptJson<{ token: string }>(conn.tokenEnc);
  return { client: new WebflowClient(token), conn };
}
