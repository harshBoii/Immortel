import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad, errorMessage } from "@/lib/visibility/apiAuth";
import { encryptJson } from "@/lib/askai/crypto";
import { WebflowClient } from "@/lib/webflow/client";

export async function GET() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const [wp, conns] = await Promise.all([
    prisma.wordPressIntegration.findUnique({ where: { tenantId: auth.companyId }, select: { siteUrl: true, status: true, siteTitle: true } }),
    prisma.cmsConnection.findMany({ where: { companyId: auth.companyId }, select: { provider: true, siteRef: true, collectionId: true, bodyField: true, status: true, updatedAt: true } }),
  ]);
  return NextResponse.json({ wordpress: wp, connections: conns });
}

/** Connect Webflow with a site API token; verifies it and lists collections. */
export async function POST(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const b = await request.json();
  if (b.provider !== "WEBFLOW") return bad("Only Webflow tokens are stored; Framer uses the code component / snippet.");
  const token = String(b.token ?? "").trim();
  try {
    const wf = new WebflowClient(token);
    const sites = await wf.listSites();
    const site = sites.sites.find((s) => s.id === b.siteId) ?? sites.sites[0];
    if (!site) return bad("No Webflow site is visible to this token");
    const cols = await wf.listCollections(site.id);
    const collectionId = b.collectionId || cols.collections.find((c) => /blog|post|faq|article/i.test(c.slug))?.id || cols.collections[0]?.id || null;
    await prisma.cmsConnection.upsert({
      where: { companyId_provider: { companyId: auth.companyId, provider: "WEBFLOW" } },
      create: { companyId: auth.companyId, provider: "WEBFLOW", siteRef: site.id, tokenEnc: encryptJson({ token }), collectionId, bodyField: b.bodyField || "post-body" },
      update: { siteRef: site.id, tokenEnc: encryptJson({ token }), collectionId, bodyField: b.bodyField || "post-body", status: "active" },
    });
    return NextResponse.json({ site, collections: cols.collections, collectionId });
  } catch (e) {
    return bad(errorMessage(e) === "WEBFLOW_UNAUTHORIZED" ? "Webflow rejected this token" : errorMessage(e));
  }
}

export async function DELETE(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const provider = new URL(request.url).searchParams.get("provider") ?? "WEBFLOW";
  await prisma.cmsConnection.deleteMany({ where: { companyId: auth.companyId, provider } });
  return NextResponse.json({ ok: true });
}
