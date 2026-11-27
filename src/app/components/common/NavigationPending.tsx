"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { PageSkeleton } from "./Skeleton";
import { skeletonForPath } from "./routeSkeleton";

/**
 * Instant feedback for page switches inside the workspace.
 *
 * When a navigation to another page starts (a link click, or a programmatic `begin(href)`), the main area
 * swaps to a skeleton shaped like the destination page right away, instead of leaving the old page on
 * screen until the new one has fully loaded. It clears as soon as the URL changes.
 *
 * Why not route `loading.tsx` files: on Next 16.1.6 production builds, any route loading boundary stopped
 * `router.refresh()` (and same-URL navigations) from showing new server data in this app — the
 * refreshed tree never committed. Many actions here rely on `router.refresh()` (Re-summarise, Run now,
 * leads, bounty scans, tenant switch), so the skeleton is driven from the client instead.
 */

type Pending = { path: string; from: string };
type NavigationPendingValue = {
  /** Path being navigated to, or null when idle. */
  pendingPath: string | null;
  /** Mark a programmatic navigation (e.g. `router.push`) as started. */
  begin: (href: string) => void;
};

const NavigationPendingContext = createContext<NavigationPendingValue>({ pendingPath: null, begin: () => {} });

export const useNavigationPending = () => useContext(NavigationPendingContext);

/** If the navigation never lands (cancelled, or redirected back to the same page), stop showing the skeleton. */
const SAFETY_TIMEOUT_MS = 20_000;

/** Same-origin page path for an href, or null for external links, files, API routes and widget assets. */
function pagePath(href: string): string | null {
  try {
    const u = new URL(href, window.location.href);
    if (u.origin !== window.location.origin) return null;
    if (/^\/(api|_next|widget|integrations|robust)(\/|$)/.test(u.pathname)) return null;
    if (/\.[a-z0-9]{2,5}$/i.test(u.pathname)) return null; // downloads and static files (.zip, .csv, .html…)
    return u.pathname;
  } catch {
    return null;
  }
}

export function NavigationPendingProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const [pending, setPending] = useState<Pending | null>(null);
  const pathRef = useRef(pathname);
  const timer = useRef<number | undefined>(undefined);

  // The URL changed: whatever navigation was pending has landed (or was replaced by another one).
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setPending(null);
  }

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  const begin = useCallback((href: string) => {
    const path = pagePath(href);
    if (!path || path === pathRef.current) return; // same page (filters, hashes) keeps its own UI
    setPending({ path, from: pathRef.current });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPending(null), SAFETY_TIMEOUT_MS);
  }, []);

  useEffect(() => {
    // Capture phase: runs before Next's <Link> handler and before any stopPropagation in the app.
    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab/window
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      if (a.closest("[data-nav-skeleton='off']")) return;
      begin(a.href);
    }
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.clearTimeout(timer.current);
    };
  }, [begin]);

  const pendingPath = pending && pending.from === pathname ? pending.path : null;
  return <NavigationPendingContext.Provider value={{ pendingPath, begin }}>{children}</NavigationPendingContext.Provider>;
}

/** The workspace's main area: the current page, or the destination's skeleton while a navigation is pending. */
export function WorkspaceMain({ children }: { children: ReactNode }) {
  const { pendingPath } = useNavigationPending();
  const sk = pendingPath ? skeletonForPath(pendingPath) : null;
  return (
    <main className="flex-1 overflow-auto min-w-0" aria-busy={sk ? true : undefined}>
      {/* Keep the current page mounted (hidden) so a cancelled navigation loses nothing. */}
      <div className={sk ? "hidden" : "contents"}>{children}</div>
      {sk ? <PageSkeleton variant={sk.variant} container={sk.container} /> : null}
    </main>
  );
}
