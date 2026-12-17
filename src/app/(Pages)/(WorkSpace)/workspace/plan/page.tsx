"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, CreditCard, Crown, ExternalLink, RefreshCw } from "lucide-react";
import { formatInr, type SignupTier, type SignupTierId } from "@/lib/subscription/signup-tiers";
import { COMPANY } from "@/app/landing/floatic/floatic-company";

type SummaryResponse = {
  success?: boolean;
  subscription: {
    tier: SignupTierId | null;
    tierName: string;
    premium: boolean;
    premiumSince: string | null;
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

type CardStatus = {
  cardSaved: boolean;
  card: { brand: string; last4: string; type: string | null } | null;
  activated: boolean;
};

type PaymentRow = {
  id: string;
  date: string;
  amountCents: number;
  currency: string;
  status: string;
  description: string;
  invoiceUrl: string | null;
};

function formatMoney(cents: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

function paymentStatusLabel(status: string) {
  if (status === "succeeded") return "Paid";
  if (status === "failed") return "Failed";
  if (status === "cancelled") return "Cancelled";
  if (status === "processing") return "Processing";
  if (status === "refunded") return "Refunded";
  return status.replace(/_/g, " ");
}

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
  const [cardStatus, setCardStatus] = useState<CardStatus | null>(null);
  const [cardCheckFailed, setCardCheckFailed] = useState(false);
  const [payments, setPayments] = useState<PaymentRow[] | null>(null);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    setPaymentsError(null);
    try {
      const res = await fetch("/api/subscription/payments", { credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPaymentsError(json.error ?? "Could not load payment history.");
        setPayments([]);
        return;
      }
      setPayments((json.payments ?? []) as PaymentRow[]);
    } catch {
      setPaymentsError("Could not load payment history.");
      setPayments([]);
    }
  }, []);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);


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

  // Ask Razorpay for the saved card. If Razorpay has it but our webhook never arrived, the
  // server activates the workspace on the spot and we reload the plan.
  const checkCard = useCallback(async () => {
    try {
      const res = await fetch("/api/subscription/card", { credentials: "include" });
      const json = (await res.json().catch(() => ({}))) as CardStatus & { error?: string };
      if (!res.ok) {
        setCardCheckFailed(true);
        return null;
      }
      setCardCheckFailed(false);
      setCardStatus(json);
      if (json.activated) await load();
      return json;
    } catch {
      setCardCheckFailed(true);
      return null;
    }
  }, [load]);

  useEffect(() => {
    void checkCard();
  }, [checkCard]);

  // Back from Razorpay: the card is confirmed by webhook, which can take a few seconds.
  useEffect(() => {
    if (!returnedFromCheckout) return;
    setCameBack(true);
    window.history.replaceState({}, "", "/workspace/plan");
    const timer = window.setInterval(async () => {
      polls.current += 1;
      const card = await checkCard();
      if (card?.cardSaved || polls.current >= 10) window.clearInterval(timer);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [returnedFromCheckout, checkCard]);

  async function saveCard() {
    setBusy("card");
    setActionError(null);
    try {
      const res = await fetch("/api/subscription/checkout", { method: "POST", credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (json.alreadySaved) {
        await checkCard();
        await load();
        return;
      }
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
  const cardSaved = cardStatus?.cardSaved ?? sub?.cardSaved ?? false;
  const cardKnown = cardStatus !== null || cardCheckFailed;
  const enquiries = data?.enquiries;
  const queryPrice = enquiries ? formatInr(enquiries.trackedQueryPriceCents) : null;

  return (
    <div className="max-w-5xl mx-auto min-h-[60vh] px-6 pb-10 pt-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 text-[var(--sibling-primary)] mb-2">
            <CreditCard className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">Workspace</span>
          </div>
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold text-foreground">
            Plan & usage
            {data?.subscription?.premium ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <Crown className="h-3.5 w-3.5" aria-hidden />
                Premium
              </span>
            ) : null}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground max-w-lg">
            The widget is free. Every plan includes every feature; plans only change how usage is billed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void load();
            void loadPayments();
            void checkCard();
          }}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-2 text-sm font-medium text-foreground hover:bg-[var(--glass)] transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {cameBack && sub && !cardSaved ? (
        <div className="mb-6 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-3 text-sm text-muted-foreground">
          Confirming your card with our payment provider… this usually takes a few seconds.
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
          {sub.premium ? (
            <section className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-6">
              <div className="flex items-start gap-3">
                <Crown className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" aria-hidden />
                <div>
                  <h2 className="text-base font-semibold text-foreground">You&apos;re a Premium workspace</h2>
                  <p className="mt-1 text-sm text-muted-foreground max-w-xl">
                    Thanks for paying for Floatic
                    {sub.premiumSince ? ` since ${formatDate(sub.premiumSince)}` : ""}. Every feature is
                    unlocked with no usage limits. Your usage and payments are below.
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          <section className={CARD}>
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Payment method
            </h3>
            {!cardKnown && !sub.cardSaved ? (
              <p className="mt-3 text-sm text-muted-foreground">Checking your saved card…</p>
            ) : cardSaved ? (
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <Check className="h-5 w-5" aria-hidden />
                  </span>
                  <div>
                    <div className="text-base font-semibold text-foreground">
                      {cardStatus?.card
                        ? `${cardStatus.card.brand} •••• ${cardStatus.card.last4}`
                        : "Card saved"}
                      {cardStatus?.card?.type ? (
                        <span className="ml-2 text-sm font-normal capitalize text-muted-foreground">
                          {cardStatus.card.type}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Saved and active. Nothing has been charged (the ₹1 card check was refunded); usage billing only starts after your{" "}
                      {enquiries?.free} free AI enquiries.
                    </p>
                  </div>
                </div>
                <span className="self-start rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 sm:self-center">
                  Card on file
                </span>
              </div>
            ) : sub.premium ? (
              <p className="mt-3 text-sm text-muted-foreground">
                No card on file. Your Premium plan is active without one.
              </p>
            ) : (
              <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-base font-semibold text-foreground">No card saved yet</div>
                  <p className="mt-1 text-sm text-muted-foreground max-w-xl">
                    Save a card to activate your workspace. A ₹1 card check is refunded right away; usage billing only
                    starts after your {enquiries?.free} free AI enquiries.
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
              </div>
            )}
          </section>

          <section>
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-foreground">
                {sub.tier ? "Your plan" : "Plans"}
              </h3>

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
                  ? `${enquiries.freeRemaining} free AI enquiries left. After that, tracked queries are ${queryPrice} each on Pay as you go.`
                  : `Your ${enquiries.free} free AI enquiries are used. Tracked queries are ${queryPrice} each on Pay as you go.`}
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
          <section>
            <h3 className="mb-4 text-sm font-semibold text-foreground">Payment history</h3>
            {payments === null ? (
              <p className="text-sm text-muted-foreground">Loading payments…</p>
            ) : paymentsError ? (
              <p className="text-sm text-destructive">{paymentsError}</p>
            ) : payments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--glass-border)] bg-[var(--glass)] p-5 text-sm text-muted-foreground">
                {sub.premium
                  ? "No card payments on record here. If you joined with a partner code, that purchase was made through the partner."
                  : "No payments yet. The ₹1 card check is refunded and isn't listed here."}
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[var(--glass-border)]">
                <ul className="divide-y divide-[var(--glass-border)]">
                  {payments.map((p) => (
                    <li
                      key={p.id}
                      className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 bg-[var(--glass-hover)] px-4 py-3 text-sm sm:grid-cols-[8rem_1fr_auto_auto_auto]"
                    >
                      <span className="text-muted-foreground">{formatDate(p.date)}</span>
                      <span className="font-medium text-foreground">{p.description}</span>
                      <span className="tabular-nums text-foreground">{formatMoney(p.amountCents, p.currency)}</span>
                      <span
                        className={`text-xs font-semibold ${
                          p.status === "succeeded"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : p.status === "failed" || p.status === "cancelled"
                              ? "text-destructive"
                              : "text-muted-foreground"
                        }`}
                      >
                        {paymentStatusLabel(p.status)}
                      </span>
                      {p.invoiceUrl ? (
                        <a
                          href={p.invoiceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--sibling-primary)] hover:underline"
                        >
                          Invoice <ExternalLink className="h-3 w-3" aria-hidden />
                        </a>
                      ) : (
                        <span />
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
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
