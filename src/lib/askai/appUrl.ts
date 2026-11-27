/**
 * The public address of this Immortel app, used in install snippets and plugin downloads so customer sites
 * load the widget from the app the owner actually signed up on. Falls back to the request's origin.
 */
export function widgetAppUrl(requestOrigin?: string): string {
  const env = process.env.NEXT_PUBLIC_APP_PRODUCTION_URL || process.env.NEXT_PUBLIC_APP_URL || "";
  return (env || requestOrigin || "").trim().replace(/\/$/, "");
}
