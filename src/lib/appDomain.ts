/**
 * Floatic's public addresses. floatic.si permanently redirects to www.floatic.si, so the www host is used
 * directly (a redirect would break cross-origin POSTs from the widget and some MCP clients).
 * immortel.vercel.app is the same deployment and stays the fallback.
 */
export const PRIMARY_APP_URL = "https://www.floatic.si";
export const FALLBACK_APP_URL = "https://immortel.vercel.app";
/** Both, for allow-lists (CSP resource/connect domains). */
export const APP_URLS = [PRIMARY_APP_URL, FALLBACK_APP_URL] as const;
