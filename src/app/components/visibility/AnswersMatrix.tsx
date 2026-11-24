"use client";

import { useState } from "react";
import { AnswerDrawer } from "./AnswerDrawer";
import { Badge } from "./ui";

type Cell = { runs: number; named: number; bestRank: number | null; avgSources: number; consistency: number | null } | null;
type Row = { id: string; query: string; isFooter: boolean; set: string | null; cells: Record<string, Cell> };
const LABEL: Record<string, string> = { CHATGPT: "ChatGPT", PERPLEXITY: "Perplexity", GEMINI: "Gemini", CLAUDE: "Claude" };

function tone(c: Cell) {
  if (!c) return "bg-foreground/5 text-muted-foreground";
  const r = c.named / c.runs;
  if (r >= 0.67) return "bg-emerald-500/15 text-emerald-900 dark:text-emerald-200";
  if (r > 0) return "bg-amber-500/15 text-amber-900 dark:text-amber-200";
  return "bg-red-500/10 text-red-900 dark:text-red-200";
}

export function AnswersMatrix({ engines, rows }: { engines: string[]; rows: Row[] }) {
  const [open, setOpen] = useState<{ promptId: string; engine?: string } | null>(null);
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-[var(--glass-border)] text-left text-xs text-muted-foreground">
              <th className="px-2 py-2 font-medium">Prompt</th>
              {engines.map((e) => <th key={e} className="px-2 py-2 text-center font-medium">{LABEL[e] ?? e}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--glass-border)]">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="max-w-[340px] px-2 py-2">
                  <button className="text-left hover:underline" onClick={() => setOpen({ promptId: r.id })}>{r.query}</button>
                  <div className="mt-0.5 flex gap-1">{r.set ? <Badge>{r.set}</Badge> : null}{r.isFooter ? <Badge tone="info">footer</Badge> : null}</div>
                </td>
                {engines.map((e) => {
                  const c = r.cells[e];
                  return (
                    <td key={e} className="px-1.5 py-1.5 text-center">
                      <button
                        className={`w-full rounded-lg px-2 py-1.5 text-xs leading-tight ${tone(c)}`}
                        onClick={() => setOpen({ promptId: r.id, engine: e })}
                        disabled={!c}
                        title={c ? `Consistency ${c.consistency != null ? Math.round(c.consistency * 100) + "%" : "n/a"}` : "No runs yet"}
                        data-testid="matrix-cell"
                      >
                        {c ? <>
                          <span className="block font-semibold">{c.named}/{c.runs} named</span>
                          <span className="block opacity-80">{c.bestRank ? `rank ${c.bestRank} · ` : ""}{c.avgSources} src</span>
                        </> : "—"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open ? <AnswerDrawer promptId={open.promptId} engine={open.engine} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
