import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const AUTH_COOKIE = 'auth';

function hasValidAuthCookie(request: NextRequest): boolean {
  const cookie = request.cookies.get(AUTH_COOKIE);
  if (!cookie?.value) return false;
  const parts = cookie.value.split('.');
  return parts.length >= 3;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith('/robust')) {
    return NextResponse.next();
  }

  const isLoginPage = pathname === '/login';
  const isRegisterPage = pathname === '/register';
  const isPasswordResetPage = pathname === '/forgot-password' || pathname === '/reset-password';
  const isDevLoginPage = pathname === '/dev/login';
  const isLandingPage = pathname === '/landing' || pathname.startsWith('/landing/');
  const isAuthApi = pathname.startsWith('/api/auth');
  const isCronApi = pathname.startsWith('/api/cron');
  const isVideosDownloadApi =
    pathname.startsWith('/api/videos') && pathname.endsWith('/download');


  const isMicroservicesApi = pathname.startsWith('/api/receive-intel');
  const isDataMineApi = pathname.startsWith('/api/geo/company-data');
  const isShopifyOAuth = pathname.startsWith('/shopify/');
  const isShopifyApi = pathname.startsWith('/api/shopify/');
  const isMcpApi = pathname.startsWith('/api/mcp') || pathname.startsWith('/api/mcpServer');
  const isPayPage = pathname.startsWith('/pay/');
  const isImageProxyApi = pathname.startsWith('/api/image-proxy');
  const isWidgetApi = pathname.startsWith('/widget/');
  const isShopifyWebhookApi = pathname.startsWith('/api/shopify/webhooks');
  // Public: key callback (server-to-server) and per-store webhook delivery only — not /webhooks/register.
  const isWooCommerceCallback = pathname === '/api/woocommerce/callback';
  const isWooCommerceWebhookDelivery =
    /^\/api\/woocommerce\/webhooks\/(?!register$)[^/]+$/.test(pathname);
  const isWooCommercePublicApi = isWooCommerceCallback || isWooCommerceWebhookDelivery;
  const isWooCommerceReturn = pathname === '/woocommerce/return';
  const isPrivacyPolicyApi = pathname.startsWith('/privacy-policy');
  const isPublicBountyHuntArticle =
    pathname.startsWith('/geo/bounty/') && pathname.endsWith('/hunt');
  const isRazorpayWebhook = pathname.startsWith('/api/razorpay/webhook');
  const isQstashCallback = pathname.startsWith('/api/qstash/callback');
  const isJobsSeed = pathname.startsWith('/api/jobs/seed');
  const isJobsRadar = pathname.startsWith('/api/jobs/radar');
  const isJobsBounty = pathname.startsWith('/api/jobs/bounty');
  const isJobsBountyPages = pathname.startsWith('/api/jobs/bounty-pages');
  const isCallCenter = pathname.startsWith('/calls/outbound-legacy');
  const isCallingAgentWebhook = pathname.startsWith('/api/calling-agent/webhook');
  const isAssetDownloadApi = pathname.startsWith('/api/assets') 
  const isWinningFormulaWebhook = pathname.startsWith('/api/meta/winning-formula/webhook');
  const isHeygenWebhook = pathname.startsWith('/api/meta/heygen/webhook');
  const isUploadCreativePage = pathname === '/upload/creative';
  // Ask AI widget public API (site key + origin checked in each route) and the free crawler check.
  const isPublicApi = pathname.startsWith('/api/public/') || pathname === '/integrations/floatic-ask-ai.zip' || pathname === '/integrations/immortel-ask-ai.zip'; // plugin links (the second is the pre-rename name) → rewritten to /api/public/wordpress-plugin
  const isPublicTool = pathname.startsWith('/tools/');

  const isPublic =
    isLoginPage ||
    isDevLoginPage ||
    isLandingPage ||
    isAuthApi ||
    isCronApi ||
    isVideosDownloadApi ||
    isMicroservicesApi ||
    isDataMineApi ||
    isShopifyOAuth ||
    isShopifyApi ||
    isMcpApi ||
    isPayPage ||
    isImageProxyApi ||
    isShopifyWebhookApi ||
    isWooCommercePublicApi ||
    isWooCommerceReturn ||
    isPrivacyPolicyApi ||
    isWidgetApi ||
    isPublicBountyHuntArticle||
    isRegisterPage||
    isPasswordResetPage||
    isRazorpayWebhook||
    isQstashCallback||
    isJobsSeed||
    isJobsRadar||
    isJobsBounty||
    isJobsBountyPages||
    isCallCenter||
    isAssetDownloadApi||
    isWinningFormulaWebhook||
    isHeygenWebhook||
    isUploadCreativePage||
    isPublicApi||
    isPublicTool||
    isCallingAgentWebhook;

  if (isPublic) {
    if ((isLoginPage || isDevLoginPage) && hasValidAuthCookie(request)) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  if (!hasValidAuthCookie(request)) {
    const landingUrl = new URL('/landing/floatic', request.url);
    landingUrl.searchParams.set('from', pathname);
    return NextResponse.redirect(landingUrl);
  }
  
  // if (pathname === '/') {
  //   return NextResponse.redirect(new URL('/geo/radar', request.url));
  // }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Static media in /public (images and video) must not be redirected by the auth checks below.
    '/((?!robust|_next/static|_next/image|favicon.ico|images|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm)$).*)',
  ],
};
