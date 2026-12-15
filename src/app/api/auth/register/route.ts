import { setAuthCookie } from "@/lib/auth";
import { NextResponse } from "next/server";
import { SubscriptionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { createCardMandateCheckoutSession } from "@/lib/subscription/dodo-checkout";
import { getSubscriptionFieldsForPlan } from "@/lib/subscription/plans";
import { isSignupTierId } from "@/lib/subscription/signup-tiers";
import { findIncompleteSignup } from "@/lib/subscription/incomplete-signup";

type CmsChoice = "Shopify" | "WordPress" | "Other" | "None";

function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

function normalizeDomain(input: string): string {
  let s = input.trim().toLowerCase();
  s = s.replace(/^https?:\/\//, "");
  s = s.replace(/^www\./, "");
  s = s.split("/")[0] ?? s;
  return s;
}

function normalizeUrl(input: string): string {
  const raw = input.trim();
  if (!raw) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://${raw}`;
}

function normalizeShopDomain(input: string): string {
  let s = input.trim().toLowerCase();
  s = s.replace(/^https?:\/\//, "");
  s = s.replace(/^www\./, "");
  s = s.split("/")[0] ?? s;
  return s;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      email,
      password,
      companyName,
      companyDomain,
      websiteUrl,
      cmsChoice,
      requestedCmsName,
      shopDomain,
      wordpressSiteUrl,
      plan: planRaw,
    }: {
      email?: unknown;
      password?: unknown;
      companyName?: unknown;
      companyDomain?: unknown;
      websiteUrl?: unknown;
      cmsChoice?: unknown;
      requestedCmsName?: unknown;
      shopDomain?: unknown;
      wordpressSiteUrl?: unknown;
      plan?: unknown;
    } = body ?? {};

    if (typeof email !== "string" || !email.trim()) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }
    if (typeof password !== "string" || password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 }
      );
    }
    if (typeof companyName !== "string" || !companyName.trim()) {
      return NextResponse.json(
        { error: "Company name is required" },
        { status: 400 }
      );
    }
    if (typeof companyDomain !== "string" || !companyDomain.trim()) {
      return NextResponse.json(
        { error: "Company domain is required" },
        { status: 400 }
      );
    }
    if (typeof websiteUrl !== "string" || !websiteUrl.trim()) {
      return NextResponse.json(
        { error: "Website URL is required" },
        { status: 400 }
      );
    }
    // Signup offers the public tiers (Free / Pay as you go / Enterprise). Whichever is
    // picked, the customer saves a card before the workspace opens.
    if (!isSignupTierId(planRaw)) {
      return NextResponse.json(
        { error: "Choose a plan to continue.", code: "PLAN_REQUIRED" },
        { status: 400 }
      );
    }
    const tier = planRaw;

    const cms = (typeof cmsChoice === "string" ? cmsChoice : "Other") as CmsChoice;
    if (!["Shopify", "WordPress", "Other", "None"].includes(cms)) {
      return NextResponse.json({ error: "Invalid CMS choice" }, { status: 400 });
    }

    const emailNormalized = email.trim().toLowerCase();
    // An unfinished signup (account made, card never saved) is resumed, not refused,
    // once the person proves it is theirs with the password they chose the first time.
    const incomplete = await findIncompleteSignup(emailNormalized);
    if (incomplete) {
      const ok =
        !!incomplete.password && (await bcrypt.compare(password, incomplete.password));
      if (!ok) {
        return NextResponse.json(
          {
            error:
              "You started signing up with this email before. Enter the same password you used then to pick up where you left off.",
            code: "RESUME_PASSWORD_MISMATCH",
          },
          { status: 401 }
        );
      }
    }
    const existing = incomplete
      ? null
      : await prisma.company.findUnique({
          where: { email: emailNormalized },
          select: { id: true },
        });
    if (existing) {
      return NextResponse.json(
        { error: "This email is already registered", code: "EMAIL_EXISTS" },
        { status: 409 }
      );
    }

    const domainNormalized = normalizeDomain(companyDomain);
    if (!domainNormalized || !domainNormalized.includes(".")) {
      return NextResponse.json(
        { error: "Company domain looks invalid" },
        { status: 400 }
      );
    }

    const websiteNormalized = normalizeUrl(websiteUrl);
    const wpSiteNormalized =
      typeof wordpressSiteUrl === "string" && wordpressSiteUrl.trim()
        ? normalizeUrl(wordpressSiteUrl)
        : null;

    const baseSlug = slugify(companyName);
    let slug = baseSlug || `company-${Date.now()}`;
    let suffix = 0;
    while (true) {
      const exists = await prisma.company.findUnique({ where: { slug }, select: { id: true } });
      if (!exists) break;
      suffix += 1;
      slug = `${baseSlug}-${suffix}`;
    }

    const requestedCmsIntegrations: string[] = [];
    if (cms === "Other") {
      if (typeof requestedCmsName !== "string" || !requestedCmsName.trim()) {
        return NextResponse.json(
          { error: "Tell us which CMS you want" },
          { status: 400 }
        );
      }
      requestedCmsIntegrations.push(requestedCmsName.trim());
    } else if (cms !== "None") {
      requestedCmsIntegrations.push(cms);
    }

    const shopDomainNormalized =
      typeof shopDomain === "string" && shopDomain.trim()
        ? normalizeShopDomain(shopDomain)
        : null;

    if (cms === "Shopify" && (!shopDomainNormalized || !shopDomainNormalized.includes("."))) {
      return NextResponse.json(
        { error: "Shop domain is required for Shopify" },
        { status: 400 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    let company: { id: string };
    if (incomplete) {
      company = await resumeIncompleteSignup({
        companyId: incomplete.id,
        tier,
        name: companyName.trim(),
        domain: domainNormalized,
        website: websiteNormalized,
        requestedCmsIntegrations,
        wordpressRequestedSiteUrl: cms === "WordPress" ? wpSiteNormalized : null,
        shopDomain: cms === "Shopify" ? shopDomainNormalized : null,
      });
    } else {
      // The subscription starts PENDING and is only activated by the subscription.active
      // webhook once the card is saved, so an abandoned checkout never yields usable quota.
      company = await prisma.company.create({
        data: {
          name: companyName.trim(),
          slug,
          domain: domainNormalized,
          website: websiteNormalized,
          email: emailNormalized,
          userName: emailNormalized,
          password: hashedPassword,
          requestedCmsIntegrations,
          wordpressRequestedSiteUrl: cms === "WordPress" ? wpSiteNormalized : null,
          subscription: {
            create: {
              ...getSubscriptionFieldsForPlan("FREE"),
              status: SubscriptionStatus.PENDING,
              provider: "dodopayments",
              metadata: { signupTier: tier },
            },
          },
        },
        select: { id: true, name: true, email: true },
      });

      if (cms === "Shopify" && shopDomainNormalized) {
        await prisma.companyIntegrationCms.create({
          data: {
            companyId: company.id,
            provider: "Shopify",
            expectedShopDomain: shopDomainNormalized,
          },
        });
      }

      await prisma.geoDataSource.create({
        data: {
          companyId: company.id,
          sourceType: "URL",
          label: "Website URL",
          rawContent: websiteNormalized,
          isActive: true,
        },
      });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? "";

    let checkoutUrl: string;
    try {
      checkoutUrl = await createCardMandateCheckoutSession({
        companyId: company.id,
        tier,
        customerEmail: emailNormalized,
        customerName: companyName.trim(),
        // /signup/success does not exist; the plan page is authenticated (the cookie is
        // set below), already shows a success banner, and reflects webhook activation.
        returnUrl: `${appUrl}/workspace/plan?checkout=success`,
      });
    } catch (err) {
      console.error("[register] card checkout", err);
      return NextResponse.json(
        { error: "Payment configuration is incomplete. Please contact support." },
        { status: 500 }
      );
    }

    await setAuthCookie(company.id);

    return NextResponse.json({ checkoutUrl, tier });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}

/**
 * Bring an unfinished signup up to date with what was just entered, then let the
 * caller open a fresh card checkout. Email, slug and password stay as they were.
 */
async function resumeIncompleteSignup(opts: {
  companyId: string;
  tier: string;
  name: string;
  domain: string;
  website: string;
  requestedCmsIntegrations: string[];
  wordpressRequestedSiteUrl: string | null;
  shopDomain: string | null;
}) {
  const { companyId } = opts;
  await prisma.$transaction(async (tx) => {
    await tx.company.update({
      where: { id: companyId },
      data: {
        name: opts.name,
        domain: opts.domain,
        website: opts.website,
        requestedCmsIntegrations: opts.requestedCmsIntegrations,
        wordpressRequestedSiteUrl: opts.wordpressRequestedSiteUrl,
      },
    });

    await tx.subscription.update({
      where: { companyId },
      data: {
        ...getSubscriptionFieldsForPlan("FREE"),
        status: SubscriptionStatus.PENDING,
        provider: "dodopayments",
        metadata: { signupTier: opts.tier },
      },
    });

    if (opts.shopDomain) {
      const shopify = await tx.companyIntegrationCms.findFirst({
        where: { companyId, provider: "Shopify" },
        select: { id: true },
      });
      if (shopify) {
        await tx.companyIntegrationCms.update({
          where: { id: shopify.id },
          data: { expectedShopDomain: opts.shopDomain },
        });
      } else {
        await tx.companyIntegrationCms.create({
          data: { companyId, provider: "Shopify", expectedShopDomain: opts.shopDomain },
        });
      }
    }

    const source = await tx.geoDataSource.findFirst({
      where: { companyId, sourceType: "URL", label: "Website URL" },
      select: { id: true },
    });
    if (source) {
      await tx.geoDataSource.update({
        where: { id: source.id },
        data: { rawContent: opts.website, isActive: true },
      });
    } else {
      await tx.geoDataSource.create({
        data: {
          companyId,
          sourceType: "URL",
          label: "Website URL",
          rawContent: opts.website,
          isActive: true,
        },
      });
    }
  });
  return { id: companyId };
}
