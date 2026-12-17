import { NextResponse } from "next/server";
import { getSession, setAuthCookie } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { completeGoogleAuth, setPendingGoogleSignup } from "@/lib/google-oauth";
import { CARD_PAGE_PATH, findIncompleteSignup, needsCard } from "@/lib/subscription/incomplete-signup";

/**
 * Google sends people back here. What happens depends on why they went:
 *  - link:   connect this Google account to the signed-in workspace.
 *  - login / signup ("Continue with Google"):
 *      Google already connected        -> sign in.
 *      no account for this email       -> continue signup with the Google email (no password needed).
 *      unfinished signup, same email   -> continue that signup (Google proved the email).
 *      finished account, not connected -> ask them to log in with their password and connect Google first.
 */
export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const go = (path: string) => NextResponse.redirect(new URL(path, origin));

  const result = await completeGoogleAuth(request.url);
  if ("error" in result) {
    const session = await getSession();
    return go(`${session ? "/workspace/account" : "/login"}?google=${result.error}`);
  }
  const { intent, identity } = result;
  const existingLink = await prisma.companyGoogleLogin.findUnique({ where: { googleSub: identity.sub } });

  if (intent === "link") {
    const session = await getSession();
    if (!session) return go("/login");
    if (existingLink && existingLink.companyId !== session.companyId) return go("/workspace/account?google=taken");
    await prisma.companyGoogleLogin.upsert({
      where: { companyId: session.companyId },
      create: { companyId: session.companyId, googleSub: identity.sub, googleEmail: identity.email },
      update: { googleSub: identity.sub, googleEmail: identity.email, connectedAt: new Date() },
    });
    return go("/workspace/account?google=connected");
  }

  if (existingLink) {
    const company = await prisma.company.findUnique({
      where: { id: existingLink.companyId },
      select: { id: true, organizationId: true, organization: { select: { _count: { select: { companies: true } } } } },
    });
    if (company) {
      await prisma.companyGoogleLogin.update({ where: { id: existingLink.id }, data: { lastUsedAt: new Date() } });
      await setAuthCookie(company.id);
      // Signup not finished (card never saved): the card page is the only place they can go.
      if (await needsCard(company.id)) return go(CARD_PAGE_PATH);
      const goHq = company.organizationId != null && (company.organization?._count.companies ?? 0) >= 1;
      return go(goHq ? "/hq" : "/");
    }
  }

  const byEmail = await prisma.company.findUnique({ where: { email: identity.email }, select: { id: true } });
  if (byEmail && !(await findIncompleteSignup(identity.email))) {
    return go(`/login?google=not_connected&email=${encodeURIComponent(identity.email)}`);
  }

  // New account, or an unfinished signup for this email: finish onboarding with the Google identity.
  await setPendingGoogleSignup(identity);
  return go("/register?google=1");
}
