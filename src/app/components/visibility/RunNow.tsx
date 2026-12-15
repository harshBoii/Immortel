"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { btnPrimary } from "./ui";

type Batch = { id: string; status: string; plannedCalls: number; completedCalls: number; failedCalls: number; costUsd: number; createdAt: string };

/** "Run now" + live progress of the current batch. Refreshes the page when the batch finishes. */
export function RunNow({ initial, lockedReason }: { initial?: Batch | null; lockedReason?: string | null }) {
  const router = useRouter();
  const [batch, setBatch] = useState<Batch | null>(initial ?? null);
  const [error, setError] = useState<{ text: string; plan: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const running = batch?.status === "RUNNING";

  useEffect(() => {
    if (!running) return;
    const t = setInterval(async () => {
      const res = await fetch("/api/visibility/status", { cache: "no-store" });
      const data = (await res.json()) as { batch: Batch | null };
      setBatch(data.batch);
      if (data.batch && data.batch.status !== "RUNNING") {
        clearInterval(t);
        setTimeout(() => router.refresh(), 2500); // metrics compute right after the batch completes
      }
    }, 4000);
    return () => clearInterval(t);
  }, [running, router]);

  async function run() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/visibility/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError({ text: data.error ?? "Could not start the run", plan: res.status === 402 });
    const s = await fetch("/api/visibility/status", { cache: "no-store" }).then((r) => r.json());
    setBatch(s.batch);
  }

  const done = (batch?.completedCalls ?? 0) + (batch?.failedCalls ?? 0);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        className={`${btnPrimary} disabled:cursor-not-allowed disabled:opacity-50`}
        onClick={run}
        disabled={busy || running || Boolean(lockedReason)}
        title={lockedReason ?? undefined}
        data-testid="run-now"
      >
        {running ? "Running…" : busy ? "Starting…" : "Run now"}
      </button>
      {lockedReason && !running ? <p className="text-[11px] text-muted-foreground">{lockedReason}</p> : null}
      {running && batch ? (
        <div className="w-56">
          <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
            <div className="h-full bg-primary transition-all" style={{ width: `${Math.round((done / Math.max(1, batch.plannedCalls)) * 100)}%` }} />
          </div>
          <p className="mt-1 text-right text-[11px] text-muted-foreground">{done} of {batch.plannedCalls} answers · ${batch.costUsd.toFixed(2)}</p>
        </div>
      ) : null}
      {error ? (
        <p className="max-w-xs text-right text-xs text-red-600" role="alert">
          {error.text}
          {error.plan ? <> · <a className="underline" href="/workspace/plan">Plan &amp; usage</a></> : null}
        </p>
      ) : null}
    </div>
  );
}
