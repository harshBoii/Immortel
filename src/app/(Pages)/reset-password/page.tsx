"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

const INPUT =
  "w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50";

function ResetPassword() {
  const token = useSearchParams()?.get("token") ?? "";
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [email, setEmail] = useState<string | null>(null);
  const [pw, setPw] = useState({ next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/auth/password/reset?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const d = await res.json().catch(() => ({}));
        if (!alive) return;
        if (res.ok) {
          setEmail(d.email ?? null);
          setState("ready");
        } else setState("invalid");
      })
      .catch(() => alive && setState("invalid"));
    return () => {
      alive = false;
    };
  }, [token]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: pw.next }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error ?? "Something went wrong. Please try again.");
        return;
      }
      window.location.replace("/");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="w-full max-w-md rounded-2xl border border-[var(--glass-border)] bg-[var(--glass)] p-7">
        <h1 className="text-xl font-semibold text-foreground">Set a new password</h1>
        {state === "checking" ? (
          <p className="mt-3 text-sm text-muted-foreground">Checking your link…</p>
        ) : state === "invalid" ? (
          <>
            <p className="mt-3 text-sm text-muted-foreground">This reset link has expired or was already used.</p>
            <Link
              href="/forgot-password"
              className="mt-5 inline-block rounded-xl bg-foreground px-4 py-3 text-sm font-semibold text-background"
            >
              Send a new link
            </Link>
          </>
        ) : (
          <form onSubmit={onSubmit} className="mt-2 grid gap-4">
            <p className="text-sm text-muted-foreground">
              {email ? `For ${email}. ` : ""}Use at least 8 characters. You&apos;ll be signed in afterwards.
            </p>
            <input className={INPUT} type="password" autoComplete="new-password" placeholder="New password" required minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            <input className={INPUT} type="password" autoComplete="new-password" placeholder="Confirm new password" required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
            {pw.confirm && pw.confirm !== pw.next ? <p className="text-sm text-destructive">The passwords don&apos;t match.</p> : null}
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <button
              type="submit"
              disabled={busy || pw.next.length < 8 || pw.next !== pw.confirm}
              className="rounded-xl bg-foreground px-4 py-3 font-semibold text-background disabled:opacity-60"
            >
              {busy ? "Saving…" : "Save password and sign in"}
            </button>
          </form>
        )}
        <Link href="/login" className="mt-6 inline-block text-sm font-semibold text-muted-foreground hover:text-foreground">
          ← Back to login
        </Link>
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPassword />
    </Suspense>
  );
}
