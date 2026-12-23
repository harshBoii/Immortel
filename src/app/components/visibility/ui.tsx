import Link from "next/link";
import type { ReactNode } from "react";
import { LinkPendingSpinner } from "@/app/components/common/LinkPendingSpinner";

/** Shared primitives for AI Visibility + Ask AI screens (Floatic glass tokens). */

export function Page({ title, subtitle, actions, children }: { title: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-2 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}

export function Card({ title, aside, children, className = "" }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4 ${className}`}>
      {title || aside ? (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title ? <h2 className="text-sm font-semibold text-foreground">{title}</h2> : <span />}
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Sample size · range · engine · run date · via API — on every number. */
export function HonestLabel({ n, range, engine, model, webSearch, from, to, note }: {
  n: number; range?: string | null; engine?: string | null; model?: string | null; webSearch?: boolean | null;
  from?: Date | string | null; to?: Date | string | null; note?: string;
}) {
  const d = (x?: Date | string | null) => (x ? new Date(x).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : null);
  const parts = [
    `n = ${n.toLocaleString()} answers`,
    range ? `range ${range}` : null,
    engine ? `${engine}${model ? ` (${model}${webSearch ? ", web search on" : ""})` : ""}` : null,
    // The metric window (last 28 days), not the dates runs happened on.
    from || to ? `window ${[d(from), d(to)].filter(Boolean).join("–")}` : null,
    "via API",
    note ?? null,
  ].filter(Boolean);
  return <p className="mt-1 text-[11px] leading-snug text-muted-foreground" data-honest-label>{parts.join(" · ")}</p>;
}

export function NotEnoughData({ n, min = 30 }: { n: number; min?: number }) {
  return (
    <div className="text-sm text-muted-foreground">
      <span className="font-medium text-foreground/80">Not enough data yet</span> · n = {n} (needs {min})
    </div>
  );
}

export function Badge({ children, tone = "neutral", strong = false }: { children: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" | "info"; /** Higher-contrast fill, border and text. */ strong?: boolean }) {
  const tones: Record<string, string> = {
    neutral: "border-[var(--glass-border)] bg-[var(--glass)] text-foreground/80",
    good: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    warn: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200",
    bad: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
    info: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  };
  const strongTones: Record<string, string> = {
    neutral: "border-foreground/50 bg-foreground/15 text-foreground",
    good: "border-emerald-600/70 bg-emerald-500/20 text-emerald-900 dark:border-emerald-400/70 dark:bg-emerald-500/25 dark:text-emerald-100",
    warn: "border-amber-600/70 bg-amber-500/20 text-amber-950 dark:border-amber-400/70 dark:bg-amber-500/25 dark:text-amber-100",
    bad: "border-red-600/70 bg-red-500/15 text-red-900 dark:border-red-400/70 dark:bg-red-500/25 dark:text-red-100",
    info: "border-sky-600/70 bg-sky-500/20 text-sky-900 dark:border-sky-400/70 dark:bg-sky-500/25 dark:text-sky-100",
  };
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${(strong ? strongTones : tones)[tone]}`}>{children}</span>;
}

/** Horizontal bar with a range band (low–high) and a point (value). Values 0–1. */
export function RangeBar({ value, low, high, tone = "primary", muted = false }: { value: number | null; low?: number | null; high?: number | null; tone?: "primary" | "rival"; muted?: boolean }) {
  const pctOf = (v: number | null | undefined) => `${Math.max(0, Math.min(1, v ?? 0)) * 100}%`;
  const color = tone === "primary" ? "bg-primary" : "bg-foreground/40";
  return (
    <div className={`relative h-2.5 w-full overflow-hidden rounded-full bg-foreground/10 ${muted ? "opacity-50" : ""}`} aria-hidden>
      {low != null && high != null ? (
        <div className={`absolute inset-y-0 ${color} opacity-25`} style={{ left: pctOf(low), width: `calc(${pctOf(high)} - ${pctOf(low)})` }} />
      ) : null}
      {value != null ? <div className={`absolute inset-y-0 left-0 ${color} opacity-80`} style={{ width: pctOf(value) }} /> : null}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--glass-border)] bg-[var(--glass)] p-8 text-center">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {children ? <div className="mx-auto mt-1 max-w-lg text-sm text-muted-foreground">{children}</div> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function LinkButton({ href, children, primary = false }: { href: string; children: ReactNode; primary?: boolean }) {
  return (
    <Link href={href} className={primary ? btnPrimary : btn}>
      {children}
      <LinkPendingSpinner />
    </Link>
  );
}

export const btn =
  "inline-flex items-center gap-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--glass)] px-3 py-1.5 text-sm font-medium text-foreground transition hover:bg-[var(--glass-hover)] disabled:opacity-50";
export const btnPrimary =
  "inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50";
export const input =
  "w-full rounded-lg border border-[var(--glass-border)] bg-background/60 px-3 py-1.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40";
/** Higher-contrast field. globals.css paints inputs with --glass-hover !important, so the fill is set through that variable. */
export const inputStrong =
  "w-full rounded-lg border border-foreground/50! [--field-border:color-mix(in_oklab,var(--foreground)_50%,transparent)] [--glass-hover:color-mix(in_oklab,var(--foreground)_10%,transparent)] px-3 py-1.5 text-sm text-foreground outline-none placeholder:text-foreground/65 focus:ring-2 focus:ring-primary/40";

export function Stat({ label, value, sub, children }: { label: string; value: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{value}</p>
      {sub ? <div className="text-xs text-muted-foreground">{sub}</div> : null}
      {children}
    </div>
  );
}

export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-[var(--glass-border)] text-xs text-muted-foreground">
            {head.map((h, i) => <th key={i} className="px-2 py-2 font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--glass-border)]">{children}</tbody>
      </table>
    </div>
  );
}

export function fmtDate(d?: Date | string | null) {
  return d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Same text on server and client (locale formatting differs between Node and browsers and breaks hydration). */
export function utcStamp(iso: string) {
  const d = new Date(iso);
  const hh = String(d.getUTCHours()).padStart(2, "0"), mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${hh}:${mm} UTC`;
}
