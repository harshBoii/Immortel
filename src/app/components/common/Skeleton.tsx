import type { CSSProperties, ReactNode } from "react";

/**
 * Loading placeholders. Server-safe (no hooks), so they work in route `loading.tsx` files and in client
 * components alike. Pulse is disabled for users who prefer reduced motion.
 */

export function Skeleton({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <div aria-hidden style={style} className={`rounded-md bg-foreground/[0.07] motion-safe:animate-pulse ${className}`} />;
}

/** Announces loading to screen readers; children are the visual placeholder. */
export function LoadingRegion({ label = "Loading", children, className = "" }: { label?: string; children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}…</span>
      {children}
    </div>
  );
}

const card = "rounded-xl border border-[var(--glass-border)] bg-[var(--glass)]";

export function SkeletonHeader({ actions = 1 }: { actions?: number }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-[70vw]" />
      </div>
      {actions > 0 ? (
        <div className="flex gap-2">
          {Array.from({ length: actions }, (_, i) => <Skeleton key={i} className="h-9 w-28 rounded-lg" />)}
        </div>
      ) : null}
    </div>
  );
}

export function SkeletonKpis({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`${card} space-y-2.5 p-4`}>
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-16" />
          <Skeleton className="h-2.5 w-32" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonChips({ count = 4 }: { count?: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-7 rounded-full" style={{ width: `${64 + ((i * 23) % 48)}px` }} />
      ))}
    </div>
  );
}

/** Table-like rows. */
export function SkeletonRows({ rows = 6, cols = 4, className = "" }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div className={`${card} overflow-hidden ${className}`}>
      <div className="flex gap-4 border-b border-[var(--glass-border)] px-4 py-3">
        {Array.from({ length: cols }, (_, i) => <Skeleton key={i} className={`h-3 ${i === 0 ? "w-40" : "w-16"}`} />)}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-4 border-b border-[var(--glass-border)]/60 px-4 py-3.5 last:border-0">
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5" />
            {r % 2 === 0 ? <Skeleton className="h-2.5 w-2/5" /> : null}
          </div>
          {Array.from({ length: cols - 1 }, (_, c) => <Skeleton key={c} className="h-3.5 w-16" />)}
        </div>
      ))}
    </div>
  );
}

/** Stacked text lines inside a card (e.g. an answer, a summary). */
export function SkeletonText({ lines = 4, className = "" }: { lines?: number; className?: string }) {
  return (
    <div className={`space-y-2 ${className}`}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={`h-3.5 ${i === lines - 1 ? "w-3/5" : i % 3 === 1 ? "w-11/12" : "w-full"}`} />
      ))}
    </div>
  );
}

export function SkeletonCard({ className = "", lines = 4, title = true }: { className?: string; lines?: number; title?: boolean }) {
  return (
    <div className={`${card} p-4 ${className}`}>
      {title ? <Skeleton className="mb-4 h-4 w-36" /> : null}
      <SkeletonText lines={lines} />
    </div>
  );
}

function SkeletonChart({ className = "" }: { className?: string }) {
  const bars = [38, 52, 44, 61, 57, 70, 64, 78, 72, 84, 76, 88];
  return (
    <div className={`${card} p-4 ${className}`}>
      <div className="mb-4 flex items-center justify-between">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <div className="flex h-40 items-end gap-2">
        {bars.map((h, i) => <Skeleton key={i} className="flex-1 rounded-sm" style={{ height: `${h}%` }} />)}
      </div>
    </div>
  );
}

export type PageSkeletonVariant = "overview" | "table" | "detail" | "form" | "cards" | "split" | "doc";

const CONTAINERS = {
  default: "mx-auto w-full max-w-6xl px-4 pb-10 pt-2 sm:px-6",
  wide: "mx-auto w-full max-w-[1400px] px-6 py-8",
  narrow: "mx-auto w-full max-w-3xl px-4 pb-10 pt-2 sm:px-6",
} as const;

/**
 * Whole-page placeholder for route `loading.tsx`. Variants roughly match the page they stand in for so the
 * swap to real content doesn't jump.
 */
export function PageSkeleton({ variant = "table", container = "default", label = "Loading page" }: {
  variant?: PageSkeletonVariant; container?: keyof typeof CONTAINERS; label?: string;
}) {
  return (
    <LoadingRegion label={label} className={CONTAINERS[container]}>
      <SkeletonHeader actions={variant === "doc" || variant === "detail" ? 0 : 1} />
      {variant === "overview" ? (
        <div className="space-y-4">
          <SkeletonKpis />
          <SkeletonChart />
          <div className="grid gap-4 lg:grid-cols-2">
            <SkeletonCard lines={5} />
            <SkeletonCard lines={5} />
          </div>
        </div>
      ) : variant === "table" ? (
        <div className="space-y-4">
          <SkeletonChips />
          <SkeletonRows rows={7} cols={4} />
        </div>
      ) : variant === "detail" ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-3">
            {[5, 3, 6, 2].map((l, i) => (
              <div key={i} className={`flex ${i % 2 ? "justify-end" : ""}`}>
                <div className={`${card} w-[85%] p-4`}><SkeletonText lines={l} /></div>
              </div>
            ))}
          </div>
          <div className="space-y-4">
            <SkeletonCard lines={4} />
            <SkeletonCard lines={3} />
          </div>
        </div>
      ) : variant === "form" ? (
        <div className="space-y-4">
          {[3, 4, 2].map((n, i) => (
            <div key={i} className={`${card} space-y-4 p-4`}>
              <Skeleton className="h-4 w-40" />
              {Array.from({ length: n }, (_, j) => (
                <div key={j} className="space-y-1.5">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-9 w-full rounded-lg" />
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : variant === "cards" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={`${card} min-h-[150px] space-y-3 p-5`}>
              <Skeleton className="h-9 w-9 rounded-xl" />
              <Skeleton className="h-4 w-28" />
              <SkeletonText lines={2} />
            </div>
          ))}
        </div>
      ) : variant === "split" ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <SkeletonRows rows={8} cols={2} />
          <SkeletonCard lines={10} />
        </div>
      ) : (
        <div className="space-y-4">
          <SkeletonCard lines={6} />
          <SkeletonCard lines={8} />
          <SkeletonCard lines={5} />
        </div>
      )}
    </LoadingRegion>
  );
}
