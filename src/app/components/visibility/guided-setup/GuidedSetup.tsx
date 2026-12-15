"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ListChecks, MessagesSquare } from "lucide-react";
import { STEP_ORDER, type SetupStepState, type SetupStepKey } from "./setup-api";
import { StepWizard } from "./StepWizard";
import { SetupChat } from "./SetupChat";

/**
 * "Set it up for me": instead of visiting each section, the owner picks how to answer.
 * Step by step (one small modal per step) or a chat with Floatic AI. Both skip steps
 * already done and save through the same APIs.
 */
/** Both ways in look the same: neither is the "real" option. */
const CHOICE =
  "inline-flex items-center gap-1.5 rounded-lg border border-primary/50 bg-primary/15 px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-primary/25";

export function GuidedSetup({ steps }: { steps: SetupStepState[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<"ui" | "chat" | null>(null);
  const todo: SetupStepKey[] = STEP_ORDER.filter((k) => !steps.find((s) => s.key === k)?.done);

  const close = useCallback(
    (changed: boolean) => {
      setMode(null);
      if (changed) router.refresh();
    },
    [router]
  );

  useEffect(() => {
    if (!mode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, close]);

  if (!todo.length) return null;

  return (
    <>
      <div className="mb-3 flex flex-col gap-3 rounded-lg border border-primary/30 bg-background/60 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-foreground">Let us set this up with you</p>
          <p className="text-xs text-muted-foreground">
            No need to visit each section. Answer {todo.length} quick step{todo.length === 1 ? "" : "s"} your way.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMode("ui")}
            className={CHOICE}
          >
            <ListChecks className="h-4 w-4" aria-hidden /> Step by step
          </button>
          <button
            type="button"
            onClick={() => setMode("chat")}
            className={CHOICE}
          >
            <MessagesSquare className="h-4 w-4" aria-hidden /> Chat with Floatic AI
          </button>
        </div>
      </div>

      {mode ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Guided setup">
          <div className="absolute inset-0" onClick={() => close(true)} aria-hidden />
          <div className={`relative w-full ${mode === "chat" ? "max-w-xl" : "max-w-lg"} rounded-2xl border border-[var(--glass-border)] bg-background p-5 shadow-2xl`}>
            {mode === "ui" ? <StepWizard steps={todo} onClose={close} /> : <SetupChat steps={todo} onClose={close} />}
          </div>
        </div>
      ) : null}
    </>
  );
}
