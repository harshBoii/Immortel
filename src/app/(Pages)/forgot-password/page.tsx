"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

const INPUT =
  "w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50";

function ForgotPassword() {
  const params = useSearchParams();
  const [email, setEmail] = useState(params?.get("email") ?? "");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setError(d.error ?? "Something went wrong. Please try again.");
      else setSent(d.message);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="w-full max-w-md rounded-2xl border border-[var(--glass-border)] bg-[var(--glass)] p-7">
        <h1 className="text-xl font-semibold text-foreground">Forgot your password?</h1>
        {sent ? (
          <>
            <p className="mt-3 text-sm text-muted-foreground">{sent}</p>
            <p className="mt-2 text-sm text-muted-foreground">The link works once, for 30 minutes. Check your spam folder if it doesn&apos;t arrive.</p>
          </>
        ) : (
          <form onSubmit={onSubmit} className="mt-2 grid gap-4">
            <p className="text-sm text-muted-foreground">Enter your email or username and we&apos;ll email you a link to set a new password.</p>
            <input
              className={INPUT}
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              placeholder="you@example.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="rounded-xl bg-foreground px-4 py-3 font-semibold text-background disabled:opacity-60"
            >
              {busy ? "Sending…" : "Email me a reset link"}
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

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <ForgotPassword />
    </Suspense>
  );
}
