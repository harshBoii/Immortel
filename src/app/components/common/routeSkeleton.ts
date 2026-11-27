import type { PageSkeletonVariant } from "./Skeleton";

export type RouteSkeleton = { variant: PageSkeletonVariant; container?: "default" | "wide" | "narrow" };

/** Which skeleton best matches the page at `pathname`, so the swap to real content doesn't jump. */
export function skeletonForPath(pathname: string): RouteSkeleton {
  const p = pathname.replace(/\/+$/, "") || "/";
  if (p === "/" || p === "/hq") return { variant: "overview" };

  if (p.startsWith("/visibility")) {
    if (p === "/visibility" || p === "/visibility/competitors") return { variant: "overview" };
    if (p === "/visibility/fixes") return { variant: "split" };
    if (p === "/visibility/facts" || p === "/visibility/connections") return { variant: "form" };
    if (p === "/visibility/methodology") return { variant: "doc" };
    return { variant: "table" };
  }
  if (p.startsWith("/ask-ai")) {
    if (/^\/ask-ai\/conversations\/[^/]+$/.test(p)) return { variant: "detail" };
    if (p === "/ask-ai/setup") return { variant: "form" };
    return { variant: "table" };
  }
  if (p.startsWith("/calls")) {
    if (p === "/calls/config") return { variant: "form", container: "wide" };
    if (p === "/calls/reports") return { variant: "overview", container: "wide" };
    return { variant: "table", container: "wide" };
  }
  if (p.startsWith("/geo")) {
    if (p === "/geo/geoknight" || p === "/geo/report" || p === "/geo/radar") return { variant: "overview" };
    if (p === "/geo/data-mine") return { variant: "form" };
    return { variant: "table" };
  }
  if (p.startsWith("/connection")) {
    if (p === "/connection" || p === "/connection/acp" || p === "/connection/ucp") return { variant: "cards" };
    if (p === "/connection/mcp") return { variant: "doc" };
    return { variant: "form" };
  }
  if (p.startsWith("/ingestion")) {
    if (p === "/ingestion") return { variant: "split" };
    if (p.startsWith("/ingestion/asset")) return { variant: "detail" };
    return { variant: "table" };
  }
  if (p.startsWith("/ad-management")) {
    if (p.startsWith("/ad-management/meta/ads")) return { variant: "detail" };
    if (p.startsWith("/ad-management/meta")) return { variant: "table" };
    return { variant: "cards" };
  }
  if (p.startsWith("/workspace")) return { variant: "overview" };
  if (p.startsWith("/company")) return { variant: "form" };
  if (p.startsWith("/help") || p.startsWith("/business")) return { variant: "doc", container: "narrow" };
  return { variant: "table" };
}
