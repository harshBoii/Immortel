import { setAuthCookie } from "@/lib/auth";
import { NextResponse } from "next/server";
import { SubscriptionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { createCardMandateCheckoutSession } from "@/lib/subscription/dodo-checkout";
import { getSubscriptionFieldsForPlan } from "@/lib/subscription/plans";
import { isSignupTierId, normalizeTier } from "@/lib/subscription/signup-tiers";
import { findIncompleteSignup } from "@/lib/subscription/incomplete-signup";
import { clearPendingGoogleSignup, getPendingGoogleSignup } from "@/lib/google-oauth";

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
      google: useGoogle,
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
      google?: unknown;
    } = body ?? {};

    // Signing up with Google: the email comes from Google (verified), and no password is needed.
    const google = useGoogle === true ? await getPendingGoogleSignup() : null;
    if (useGoogle === true && !google) {
      return NextResponse.json(
        { error: "Your Google sign-in expired. Choose Continue with Google again.", code: "GOOGLE_EXPIRED" },
        { status: 400 }
      );
    }

    if (typeof email !== "string" || !email.trim()) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }
    if (google && email.trim().toLowerCase() !== google.email) {
      return NextResponse.json({ error: "Use the email of the Google account you chose." }, { status: 400 });
    }
    if (!google && (typeof password !== "string" || password.length < 8)) {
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
    const tier = normalizeTier(planRaw);

    const cms = (typeof cmsChoice === "string" ? cmsChoice : "Other") as CmsChoice;
    if (!["Shopify", "WordPress", "Other", "None"].includes(cms)) {
      return NextResponse.json({ error: "Invalid CMS choice" }, { status: 400 });
    }

    const emailNormalized = email.trim().toLowerCase();
    // An unfinished signup (account made, card never saved) is resumed, not refused.
    // The password entered now replaces the old one: signup does not verify email
    // ownership, so this grants nothing beyond registering a fresh, unused email would.
    const incomplete = await findIncompleteSignup(emailNormalized);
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

    const hashedPassword =
      typeof password === "string" && password.length >= 8 ? await bcrypt.hash(password, 10) : null;

    let company: { id: string };
    if (incomplete) {
      company = await resumeIncompleteSignup({
        companyId: incomplete.id,
        password: hashedPassword,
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

    if (google) {
      // Connect the Google account used to sign up, so "Continue with Google" signs them in next time.
      const taken = await prisma.companyGoogleLogin.findUnique({ where: { googleSub: google.sub } });
      if (!taken || taken.companyId === company.id) {
        await prisma.companyGoogleLogin.upsert({
          where: { companyId: company.id },
          create: { companyId: company.id, googleSub: google.sub, googleEmail: google.email },
          update: { googleSub: google.sub, googleEmail: google.email },
        });
      }
      await clearPendingGoogleSignup();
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
 * caller open a fresh card checkout. The newest password wins; email and slug stay.
 */
async function resumeIncompleteSignup(opts: {
  companyId: string;
  /** Null when resuming with Google: the password set earlier (if any) is kept. */
  password: string | null;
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
        ...(opts.password ? { password: opts.password } : {}),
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
