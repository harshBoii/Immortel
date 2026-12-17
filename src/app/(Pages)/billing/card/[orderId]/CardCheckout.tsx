"use client";

import { useCallback, useEffect, useState } from "react";

type RazorpayInstance = { open: () => void };
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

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

export default function CardCheckout(props: {
  keyId: string;
  orderId: string;
  customerId: string | null;
  amount: number;
  currency: string;
  notes: Record<string, string>;
  name: string;
  email: string;
  returnPath: string;
}) {
  const [state, setState] = useState<"opening" | "open" | "closed" | "error" | "done">("opening");

  const open = useCallback(async () => {
    try {
      const Razorpay = await loadCheckout();
      const rzp = new Razorpay({
        key: props.keyId,
        order_id: props.orderId,
        customer_id: props.customerId ?? undefined,
        recurring: "1",
        amount: props.amount,
        currency: props.currency,
        name: "Floatic",
        description: "Save your card for usage billing (₹1 check, refunded)",
        prefill: { name: props.name, email: props.email },
        notes: props.notes,
        theme: { color: "#111111" },
        handler: () => {
          setState("done");
          window.location.replace(props.returnPath);
        },
        modal: { ondismiss: () => setState("closed") },
      });
      rzp.open();
      setState("open");
    } catch {
      setState("error");
    }
  }, [props]);

  // Open the card form straight away. The timer is cleared on unmount, so a remount
  // (React strict mode) never opens it twice.
  useEffect(() => {
    const timer = window.setTimeout(() => void open(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  const message =
    state === "error"
      ? "The secure card form could not load. Check your connection and try again."
      : state === "closed"
        ? "The card form was closed before your card was saved."
        : state === "done"
          ? "Card saved. Taking you back…"
          : "Opening the secure card form…";

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="w-full max-w-md rounded-2xl border border-[var(--glass-border)] bg-[var(--glass)] p-6 text-center">
        <h1 className="text-lg font-semibold text-foreground">Save your card</h1>
        <p className="mt-2 text-sm text-muted-foreground">{message}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          A ₹1 check confirms your card and is refunded right away. Payments are handled by Razorpay.
        </p>
        {state === "closed" || state === "error" ? (
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setState("opening");
                void open();
              }}
              className="rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background"
            >
              Open card form
            </button>
            <a
              href="/workspace/plan"
              className="rounded-lg border border-[var(--glass-border)] px-4 py-2 text-sm font-semibold text-foreground"
            >
              Back to workspace
            </a>
          </div>
        ) : null}
      </div>
    </main>
  );
}
