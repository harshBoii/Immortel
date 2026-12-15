"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, CreditCard, RefreshCw } from "lucide-react";
import type { SignupTier, SignupTierId } from "@/lib/subscription/signup-tiers";
import { COMPANY } from "@/app/landing/floatic/floatic-company";

type SummaryResponse = {
  success?: boolean;
  subscription: {
    tier: SignupTierId;
    tierName: string;
    status: string;
    cardSaved: boolean;
  } | null;
  tiers: SignupTier[];
  usage: {
    periodStart: string;
    periodEnd: string;
    activity: { key: string; label: string; used: number }[];
  } | null;
  enquiries: {
    used: number;
    free: number;
    freeRemaining: number;
    trackedQueryPriceCents: number;
    currency: string;
  };
  error?: string;
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

const CARD = "rounded-2xl border border-[var(--glass-border)] bg-[var(--glass)]/60 p-6";

function WorkspacePlanContent() {
  const searchParams = useSearchParams();
  const returnedFromCheckout = searchParams?.get("checkout") === "success";

  const [data, setData] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [cameBack, setCameBack] = useState(false);
  const polls = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/subscription", { credentials: "include" });
      const json = (await res.json().catch(() => ({}))) as SummaryResponse;
      if (!res.ok) {
        setError(json.error ?? "Failed to load your plan");
        setData(null);
        return null;
      }
      setData(json);
      return json;
    } catch {
      setError("Failed to load your plan");
      setData(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Back from Dodo: the card is confirmed by webhook, which can take a few seconds.
  useEffect(() => {
    if (!returnedFromCheckout) return;
    setCameBack(true);
    window.history.replaceState({}, "", "/workspace/plan");
    const timer = window.setInterval(async () => {
      polls.current += 1;
      const json = await load();
      if (json?.subscription?.cardSaved || polls.current >= 10) window.clearInterval(timer);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [returnedFromCheckout, load]);

  async function saveCard() {
    setBusy("card");
    setActionError(null);
    try {
      const res = await fetch("/api/subscription/checkout", { method: "POST", credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.checkoutUrl) {
        setActionError(json.error ?? "Could not open the card form");
        return;
      }
      window.location.href = json.checkoutUrl as string;
    } catch {
      setActionError("Could not open the card form");
    } finally {
      setBusy(null);
    }
  }

  async function switchTier(tier: SignupTierId) {
    setBusy(tier);
    setActionError(null);
    try {
      const res = await fetch("/api/subscription/tier", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ tier }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(json.error ?? "Could not change your plan");
        return;
      }
      await load();
    } catch {
      setActionError("Could not change your plan");
    } finally {
      setBusy(null);
    }
  }

  const sub = data?.subscription ?? null;
  const enquiries = data?.enquiries;
  const queryPrice = enquiries ? (enquiries.trackedQueryPriceCents / 100).toFixed(2) : null;

  return (
    <div className="max-w-5xl mx-auto min-h-[60vh] px-6 pb-10 pt-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 text-[var(--sibling-primary)] mb-2">
            <CreditCard className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">Workspace</span>
          </div>
          <h1 className="text-2xl font-semibold text-foreground">Plan & usage</h1>
          <p className="mt-1 text-sm text-muted-foreground max-w-lg">
            The widget is free. Every plan includes every feature; plans only change how usage is billed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-2 text-sm font-medium text-foreground hover:bg-[var(--glass)] transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {cameBack && sub ? (
        <div
          className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
            sub.cardSaved
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "border-[var(--glass-border)] bg-[var(--glass-hover)] text-muted-foreground"
          }`}
        >
          {sub.cardSaved
            ? "Card saved. Your workspace is active."
            : "Confirming your card with our payment provider… this usually takes a few seconds."}
        </div>
      ) : null}

      {loading && !data ? (
        <div className="rounded-xl border border-dashed border-[var(--glass-border)] bg-[var(--glass)] p-8 text-center text-sm text-muted-foreground">
          Loading your plan…
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive mb-6">
          {error}
        </div>
      ) : null}

      {actionError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive mb-6">
          {actionError}
        </div>
      ) : null}

      {data && !sub ? (
        <div className="rounded-xl border border-dashed border-[var(--glass-border)] bg-[var(--glass)] p-8 text-center text-sm text-muted-foreground">
          No subscription found for this workspace.
        </div>
      ) : null}

      {data && sub ? (
        <div className="grid gap-8">
          {!sub.cardSaved ? (
            <section className={`${CARD} flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between`}>
              <div>
                <h2 className="text-base font-semibold text-foreground">Save a card to activate your workspace</h2>
                <p className="mt-1 text-sm text-muted-foreground max-w-xl">
                  Nothing is charged today. Your card is kept for usage billing, which only starts after your{" "}
                  {enquiries?.free} free AI enquiries.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void saveCard()}
                disabled={busy === "card"}
                className="shrink-0 rounded-xl bg-[var(--sibling-primary)] px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {busy === "card" ? "Opening…" : "Save card →"}
              </button>
            </section>
          ) : null}

          <section>
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-foreground">Your plan</h3>
              {sub.cardSaved ? (
                <span className="text-xs text-muted-foreground">Card on file</span>
              ) : null}
            </div>
            <div className="grid gap-3">
              {data.tiers.map((tier) => {
                const current = tier.id === sub.tier;
                return (
                  <div
                    key={tier.id}
                    className={`grid gap-4 rounded-xl border p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-6 ${
                      current
                        ? "border-[var(--sibling-primary)] bg-[var(--sibling-primary)]/10 ring-1 ring-[var(--sibling-primary)]/30"
                        : "border-[var(--glass-border)] bg-[var(--glass-hover)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        {tier.label}
                      </span>
                      <div className="mt-1 text-lg font-semibold text-foreground">{tier.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                        <span className="whitespace-nowrap text-xl font-semibold text-foreground">{tier.price}</span>
                        <span className="text-sm text-muted-foreground">{tier.priceUnit}</span>
                      </div>
                      <p className="mt-1.5 text-sm text-muted-foreground">{tier.description}</p>
                    </div>
                    <ul className="grid gap-1.5 text-sm text-foreground/85 sm:border-l sm:border-[var(--glass-border)] sm:pl-6">
                      {tier.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sibling-primary)]" aria-hidden />
                          {b}
                        </li>
                      ))}
                    </ul>
                    <div className="flex sm:justify-end">
                      {current ? (
                        <span className="rounded-lg border border-[var(--sibling-primary)]/40 px-3 py-1.5 text-xs font-semibold text-[var(--sibling-primary)]">
                          Current plan
                        </span>
                      ) : tier.id === "enterprise" ? (
                        <a
                          href={`mailto:${COMPANY.email}?subject=${encodeURIComponent("Floatic Enterprise")}`}
                          className="rounded-lg border border-[var(--glass-border)] px-3 py-1.5 text-xs font-semibold text-foreground hover:border-[var(--sibling-primary)]/50"
                        >
                          Talk to us
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void switchTier(tier.id)}
                          disabled={busy === tier.id}
                          className="rounded-lg border border-[var(--glass-border)] px-3 py-1.5 text-xs font-semibold text-foreground hover:border-[var(--sibling-primary)]/50 disabled:opacity-50"
                        >
                          {busy === tier.id ? "Switching…" : `Switch to ${tier.name}`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {enquiries ? (
            <section className={CARD}>
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-foreground">AI enquiries</h3>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {Math.min(enquiries.used, enquiries.free)} / {enquiries.free} free used
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted/50">
                <div
                  className="h-full rounded-full bg-[var(--sibling-primary)] transition-all duration-500"
                  style={{ width: `${Math.min(100, (enquiries.used / Math.max(1, enquiries.free)) * 100)}%` }}
                />
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                {enquiries.freeRemaining > 0
                  ? `${enquiries.freeRemaining} free AI enquiries left. After that, tracked queries are $${queryPrice} each on Pay as you go.`
                  : `Your ${enquiries.free} free AI enquiries are used. Tracked queries are $${queryPrice} each on Pay as you go.`}
              </p>
            </section>
          ) : null}

          {data.usage ? (
            <section>
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-foreground">Activity this period</h3>
                <span className="text-xs text-muted-foreground">
                  {formatDate(data.usage.periodStart)} – {formatDate(data.usage.periodEnd)} · no limits
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {data.usage.activity.map((a) => (
                  <div key={a.key} className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] p-4">
                    <div className="text-sm text-muted-foreground">{a.label}</div>
                    <div className="mt-1 text-2xl font-semibold text-foreground tabular-nums">{a.used}</div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function WorkspacePlanPage() {
  return (
    <Suspense
      fallback={<div className="max-w-5xl mx-auto px-6 py-10 text-sm text-muted-foreground">Loading…</div>}
    >
      <WorkspacePlanContent />
    </Suspense>
  );
}
