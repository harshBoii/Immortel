"use client";

import { useState, type FormEvent } from "react";

type RazorpayInstance = { open: () => void };
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

type CardOrder = {
  orderId: string;
  customerId: string;
  amount: number;
  currency: string;
  notes: Record<string, string>;
  keyId: string;
  name: string;
  email: string;
  contact: string;
};

const CHECKOUT_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

function loadCheckout(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CHECKOUT_SCRIPT;
    script.async = true;
    script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error("Razorpay not loaded")));
    script.onerror = () => reject(new Error("Could not load Razorpay"));
    document.body.appendChild(script);
  });
}

export default function CardCheckout({ returnPath }: { returnPath: string }) {
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<CardOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [done, setDone] = useState(false);
  const [slow, setSlow] = useState(false);

  // After Razorpay reports success, wait until our side has the card (webhook or a direct
  // check with Razorpay) before going in: the workspace stays locked until then.
  async function confirmAndEnter() {
    setDone(true);
    setSlow(false);
    for (let i = 0; i < 15; i++) {
      try {
        const res = await fetch("/api/subscription/card", { credentials: "include", cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.cardSaved) {
          window.location.replace(returnPath);
          return;
        }
      } catch {
        // keep trying
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    setSlow(true);
  }

  async function logOut() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => {});
    window.location.replace("/landing/floatic");
  }

  async function openCheckout(o: CardOrder) {
    const Razorpay = await loadCheckout();
    const rzp = new Razorpay({
      key: o.keyId,
      order_id: o.orderId,
      customer_id: o.customerId,
      recurring: "1",
      amount: o.amount,
      currency: o.currency,
      name: "Floatic",
      description: "Save your card for usage billing (₹1 check, refunded)",
      prefill: { name: o.name, email: o.email, contact: o.contact },
      notes: o.notes,
      theme: { color: "#111111" },
      handler: () => {
        void confirmAndEnter();
      },
      modal: { ondismiss: () => setClosed(true) },
    });
    setClosed(false);
    rzp.open();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // Reuse the order already made for this number if the form was only closed.
      let o = order && order.contact.endsWith(phone.replace(/\D/g, "").slice(-10)) ? order : null;
      if (!o) {
        const res = await fetch("/api/subscription/card-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ contact: phone }),
        });
        const json = await res.json().catch(() => ({}));
        if (json.alreadySaved) {
          window.location.replace(returnPath);
          return;
        }
        if (!res.ok) {
          setError(json.error ?? "Could not open the card form. Please try again.");
          return;
        }
        o = json as CardOrder;
        setOrder(o);
      }
      await openCheckout(o);
    } catch {
      setError("The secure card form could not load. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-2xl border border-[var(--glass-border)] bg-[var(--glass)] p-6"
      >
        <h1 className="text-lg font-semibold text-foreground">Save your card</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {done && slow
            ? "Your payment went through, but we're still confirming the card. This can take a minute."
            : done
              ? "Confirming your card…"
            : closed
              ? "The card form was closed before your card was saved."
              : "Save a card to open your workspace. Razorpay needs a mobile number to save a card for usage billing."}
        </p>

        <label htmlFor="card-phone" className="mt-5 block text-sm font-medium text-foreground">
          Mobile number
        </label>
        <input
          id="card-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          placeholder="98765 43210"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="mt-2 w-full rounded-lg border border-[var(--glass-border)] bg-background/40 px-3 py-2 text-sm text-foreground outline-none focus:border-foreground"
        />
        <p className="mt-1 text-xs text-muted-foreground">10-digit Indian mobile, or include your country code (+…).</p>

        {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void logOut()}
            className="text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            Log out
          </button>
          {done && slow ? (
            <button
              type="button"
              onClick={() => void confirmAndEnter()}
              className="rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background"
            >
              Check again
            </button>
          ) : (
          <button
            type="submit"
            disabled={busy || done}
            className="rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background disabled:opacity-60"
          >
            {busy ? "Opening…" : done ? "Confirming…" : closed ? "Open card form again" : "Continue to card"}
          </button>
          )}
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          A ₹1 check confirms your card and is refunded right away. Payments are handled by Razorpay.
        </p>
      </form>
    </main>
  );
}
