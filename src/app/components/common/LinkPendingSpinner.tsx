"use client";

import { useLinkStatus } from "next/link";

/**
 * Render inside a <Link>: a small spinner while that link's navigation is in flight. It fades in after a
 * short delay so quick navigations don't flicker.
 */
export function LinkPendingSpinner({ className = "" }: { className?: string }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span aria-hidden className={`inline-flex shrink-0 opacity-0 animate-[nav-pending-in_150ms_ease-out_120ms_forwards] ${className}`}>
      <span className="h-3 w-3 rounded-full border-[1.5px] border-current border-t-transparent motion-safe:animate-spin" />
    </span>
  );
}
