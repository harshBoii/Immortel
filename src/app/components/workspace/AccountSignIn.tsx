"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, KeyRound, Loader2, Trash2, UserRound } from "lucide-react";
import { GoogleButton, GoogleMark, GOOGLE_ERRORS } from "@/app/components/common/GoogleButton";

type Status = {
  available: boolean;
  accountEmail: string | null;
  userName: string | null;
  hasPassword: boolean;
  google: { email: string; connectedAt: string; lastUsedAt: string | null } | null;
};

const CARD = "rounded-2xl border border-[var(--glass-border)] bg-[var(--glass)]/60 p-6";
const INPUT =
  "w-full rounded-xl border border-[var(--glass-border)] bg-background/40 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";

const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Workspace → Account & sign-in: connect or disconnect Google, set or change the password, delete the account. */
export function AccountSignIn() {
  const [status, setStatus] = useState<Status | null>(null);
  const [notice, setNotice] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pw, setPw] = useState({ current: "", next: "" });
  // Disconnecting Google means saving a username and password first.
  const [unlink, setUnlink] = useState<{ open: boolean; userName: string; current: string; next: string; confirm: string }>({
    open: false,
    userName: "",
    current: "",
    next: "",
    confirm: "",
  });
  const [del, setDel] = useState({ open: false, email: "", password: "" });

  const fetchStatus = useCallback(() => fetch("/api/auth/google/status", { cache: "no-store" }).then((r) => r.json() as Promise<Status>), []);
  const reload = useCallback(async () => setStatus(await fetchStatus()), [fetchStatus]);

  useEffect(() => {
    let alive = true;
    const flag = new URLSearchParams(window.location.search).get("google");
    if (flag) window.history.replaceState({}, "", "/workspace/account");
    fetchStatus()
      .then((s) => {
        if (!alive) return;
        setStatus(s);
        // Back from Google: say what happened.
        if (flag === "connected") setNotice({ tone: "good", text: "Google is connected. You can now log in with Continue with Google." });
        else if (flag && GOOGLE_ERRORS[flag]) setNotice({ tone: "bad", text: GOOGLE_ERRORS[flag] });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [fetchStatus]);

  function startDisconnect() {
    setNotice(null);
    setUnlink({ open: true, userName: status?.google?.email ?? status?.userName ?? "", current: "", next: "", confirm: "" });
  }

  async function disconnect() {
    setBusy("disconnect");
    setNotice(null);
    const res = await fetch("/api/auth/google/disconnect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userName: unlink.userName, currentPassword: unlink.current, newPassword: unlink.next }),
    });
    const d = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setNotice({ tone: "bad", text: d.error ?? "Couldn't disconnect Google." });
    setUnlink({ open: false, userName: "", current: "", next: "", confirm: "" });
    setNotice({ tone: "good", text: `Google is disconnected. Log in with ${d.userName ?? "your username"} (or your email) and your password.` });
    await reload();
  }

  async function deleteAccount() {
    setBusy("delete");
    setNotice(null);
    const res = await fetch("/api/account", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmEmail: del.email, password: del.password }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(null);
      return setNotice({ tone: "bad", text: d.error ?? "Couldn't delete your account." });
    }
    window.location.replace("/landing/floatic");
  }

  async function savePassword() {
    setBusy("password");
    setNotice(null);
    const res = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: pw.current, newPassword: pw.next }),
    });
    const d = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setNotice({ tone: "bad", text: d.error ?? "Couldn't save your password." });
    setPw({ current: "", next: "" });
    setNotice({ tone: "good", text: status?.hasPassword ? "Password changed." : "Password set. You can now also log in with your email and password." });
    await reload();
  }

  return (
    <div className="max-w-3xl mx-auto min-h-[60vh] px-6 pb-10 pt-6">
      <div className="mb-8">
        <div className="mb-2 flex items-center gap-2 text-[var(--sibling-primary)]">
          <UserRound className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-wider">Workspace</span>
        </div>
        <h1 className="text-2xl font-semibold text-foreground">Account & sign-in</h1>
        <p className="mt-1 max-w-lg text-sm text-muted-foreground">How you log in to Floatic{status?.accountEmail ? ` as ${status.accountEmail}` : ""}.</p>
      </div>

      {notice ? (
        <div
          className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
            notice.tone === "good" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
          role="status"
        >
          {notice.text}
        </div>
      ) : null}

      {!status ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
      ) : (
        <div className="grid gap-6">
          <section className={CARD}>
            <h2 className="text-base font-semibold text-foreground">Sign in with Google</h2>
            {status.google ? (
              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white"><GoogleMark className="h-5 w-5" /></span>
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      {status.google.email}
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <Check className="h-3 w-3" aria-hidden /> Connected
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Connected {fmt(status.google.connectedAt)}
                      {status.google.lastUsedAt ? ` · last used ${fmt(status.google.lastUsedAt)}` : ""}
                    </div>
                  </div>
                </div>
                {!unlink.open ? (
                  <button
                    type="button"
                    onClick={startDisconnect}
                    className="self-start rounded-xl border border-[var(--glass-border)] px-4 py-2 text-sm font-medium text-foreground hover:bg-[var(--glass-hover)] sm:self-center"
                  >
                    Disconnect
                  </button>
                ) : null}
              </div>
            ) : null}
            {status.google && unlink.open ? (
              <div className="mt-5 rounded-xl border border-[var(--glass-border)] bg-background/30 p-4">
                <h3 className="text-sm font-semibold text-foreground">Save a username and password first</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  After Google is disconnected you&apos;ll log in with this username (or your email) and password.
                </p>
                <div className="mt-4 grid max-w-md gap-3">
                  <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
                    Username
                    <input
                      className={INPUT}
                      autoComplete="username"
                      autoCapitalize="none"
                      value={unlink.userName}
                      onChange={(e) => setUnlink({ ...unlink, userName: e.target.value })}
                    />
                  </label>
                  {status.hasPassword ? (
                    <input className={INPUT} type="password" autoComplete="current-password" placeholder="Current password" value={unlink.current} onChange={(e) => setUnlink({ ...unlink, current: e.target.value })} />
                  ) : null}
                  <input className={INPUT} type="password" autoComplete="new-password" placeholder="New password (8+ characters)" value={unlink.next} onChange={(e) => setUnlink({ ...unlink, next: e.target.value })} />
                  <input className={INPUT} type="password" autoComplete="new-password" placeholder="Confirm new password" value={unlink.confirm} onChange={(e) => setUnlink({ ...unlink, confirm: e.target.value })} />
                  {unlink.confirm && unlink.confirm !== unlink.next ? (
                    <p className="text-xs text-destructive">The passwords don&apos;t match.</p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void disconnect()}
                      disabled={
                        busy === "disconnect" ||
                        unlink.userName.trim().length < 3 ||
                        unlink.next.length < 8 ||
                        unlink.next !== unlink.confirm ||
                        (status.hasPassword && !unlink.current)
                      }
                      className="rounded-xl bg-[var(--sibling-primary)] px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      {busy === "disconnect" ? "Saving…" : "Save and disconnect Google"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setUnlink({ open: false, userName: "", current: "", next: "", confirm: "" })}
                      className="rounded-xl border border-[var(--glass-border)] px-4 py-2.5 text-sm font-medium text-foreground hover:bg-[var(--glass-hover)]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
            {!status.google ? (
              <>
                <p className="mt-1 text-sm text-muted-foreground">
                  Connect your Google account to log in with one click, without typing your password.
                </p>
                {status.available ? (
                  <div className="mt-4 max-w-xs">
                    <GoogleButton intent="link" label="Connect Google" />
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">Sign in with Google isn&apos;t available right now.</p>
                )}
              </>
            ) : null}
          </section>

          <section className={CARD}>
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <KeyRound className="h-4 w-4 text-muted-foreground" aria-hidden /> {status.hasPassword ? "Change password" : "Set a password"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {status.hasPassword ? "Use at least 8 characters." : "You signed up with Google. Add a password to also log in with your email."}
            </p>
            <div className="mt-4 grid max-w-md gap-3">
              {status.hasPassword ? (
                <input className={INPUT} type="password" autoComplete="current-password" placeholder="Current password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
              ) : null}
              <input className={INPUT} type="password" autoComplete="new-password" placeholder="New password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
              <button
                type="button"
                onClick={() => void savePassword()}
                disabled={busy === "password" || pw.next.length < 8 || (status.hasPassword && !pw.current)}
                className="justify-self-start rounded-xl bg-[var(--sibling-primary)] px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {busy === "password" ? "Saving…" : status.hasPassword ? "Change password" : "Set password"}
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-destructive/30 bg-destructive/[0.04] p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <Trash2 className="h-4 w-4 text-destructive" aria-hidden /> Delete account
            </h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Permanently deletes this workspace and everything in it: prompts, results, pages, connections and billing
              details. Your saved card is removed so it can&apos;t be charged again. This can&apos;t be undone.
            </p>
            {!del.open ? (
              <button
                type="button"
                onClick={() => {
                  setNotice(null);
                  setDel({ open: true, email: "", password: "" });
                }}
                className="mt-4 rounded-xl border border-destructive/50 px-4 py-2 text-sm font-semibold text-destructive hover:bg-destructive/10"
              >
                Delete account…
              </button>
            ) : (
              <div className="mt-4 grid max-w-md gap-3">
                <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
                  Type {status.accountEmail ?? "your account email"} to confirm
                  <input
                    className={INPUT}
                    autoComplete="off"
                    autoCapitalize="none"
                    value={del.email}
                    onChange={(e) => setDel({ ...del, email: e.target.value })}
                  />
                </label>
                {status.hasPassword ? (
                  <input className={INPUT} type="password" autoComplete="current-password" placeholder="Your password" value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} />
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void deleteAccount()}
                    disabled={
                      busy === "delete" ||
                      del.email.trim().toLowerCase() !== (status.accountEmail ?? "").toLowerCase() ||
                      (status.hasPassword && !del.password)
                    }
                    className="rounded-xl bg-destructive px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {busy === "delete" ? "Deleting…" : "Permanently delete account"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDel({ open: false, email: "", password: "" })}
                    className="rounded-xl border border-[var(--glass-border)] px-4 py-2.5 text-sm font-medium text-foreground hover:bg-[var(--glass-hover)]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
