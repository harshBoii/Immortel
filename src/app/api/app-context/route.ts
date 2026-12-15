import { NextResponse } from "next/server";
import { IntegrationProvider } from "@prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isPremium } from "@/lib/subscription/premium";

export async function GET() {
  const session = await getSession();
  if (!session?.companyId) {
    return NextResponse.json(
      {
        success: false,
        error: "Not authenticated",
        company: null,
        shopify: null,
        shopifyConnectUrl: null,
        expectedShopDomain: null,
        wordpressIntegration: null,
        woocommerce: null,
        meta: null,
        hqEligible: false,
        organizationName: null,
        organizationCompanies: null,
      },
      { status: 401 }
    );
  }

  const companyId = session.companyId;

  const [company, shop, cms, wp, wc, meta] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        email: true,
        isOrg: true,
        organizationId: true,
        subscription: { select: { plan: true, status: true, metadata: true } },
        organization: {
          select: {
            id: true,
            name: true,
            _count: { select: { companies: true } },
          },
        },
      },
    }),
    prisma.shopifyShop.findFirst({
      where: { companyId, status: "installed" },
      orderBy: { createdAt: "desc" },
      select: { id: true, shopDomain: true, status: true },
    }),
    prisma.companyIntegrationCms.findUnique({
      where: {
        companyId_provider: {
          companyId,
          provider: IntegrationProvider.Shopify,
        },
      },
      select: { connectUrl: true, expectedShopDomain: true },
    }),
    prisma.wordPressIntegration.findUnique({
      where: { tenantId: companyId },
      select: {
        tenantId: true,
        siteUrl: true,
        siteTitle: true,
        authUrl: true,
        userLogin: true,
        status: true,
        connectedAt: true,
      },
    }),
    prisma.wooCommerceStore.findFirst({
      where: { companyId, status: "installed" },
      orderBy: { installedAt: "desc" },
      select: { id: true, storeUrl: true, status: true, keyPermissions: true, installedAt: true },
    }),
    prisma.metaIntegration.findUnique({
      where: { companyId },
      select: { adAccountId: true, fbPageId: true, lastRefreshed: true, createdAt: true },
    }),
  ]);

  if (!company) {
    return NextResponse.json(
      {
        success: false,
        error: "Company not found",
        company: null,
        shopify: null,
        shopifyConnectUrl: null,
        expectedShopDomain: null,
        wordpressIntegration: null,
        woocommerce: null,
        meta: null,
        hqEligible: false,
        organizationName: null,
        organizationCompanies: null,
      },
      { status: 404 }
    );
  }

  const shopifyConnectUrl =
    cms?.connectUrl?.trim() ? cms.connectUrl.trim() : null;

  const expectedShopDomain = cms?.expectedShopDomain?.trim() ?? "";

  const org = company.organization;
  const hqEligible = Boolean(
    company.organizationId && org && org._count.companies >= 1
  );

  let organizationCompanies: Array<{ id: string; name: string; isOrg: boolean }> | null = null;
  if (company.organizationId && hqEligible) {
    organizationCompanies = await prisma.company.findMany({
      where: { organizationId: company.organizationId },
      select: { id: true, name: true, isOrg: true },
      orderBy: { name: "asc" },
    });
  }

  // Expose only the Premium flag, never the raw subscription row.
  const { subscription: companySubscription, ...companyFields } = company ?? {};
  return NextResponse.json({
    success: true,
    company: company ? { ...companyFields, premium: isPremium(companySubscription) } : null,
    shopify: shop,
    shopifyConnectUrl,
    expectedShopDomain,
    wordpressIntegration: wp,
    woocommerce: wc,
    meta,
    hqEligible,
    organizationName: org?.name ?? null,
    organizationCompanies,
  });
}

