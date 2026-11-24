"use client";

import { useMemo, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type MetricPoint = { computedAt: string; engine: string | null; mentionRate: number | null; rangeLow: number | null; rangeHigh: number | null; n: number; formulaVersion: number };
type Annotation = { at: string; kind: string; label: string };

const LABEL: Record<string, string> = { ALL: "All engines", CHATGPT: "ChatGPT", PERPLEXITY: "Perplexity", GEMINI: "Gemini", CLAUDE: "Claude" };
const PIN: Record<string, { color: string; mark: string }> = {
  FIX_PUBLISHED: { color: "#059669", mark: "▲" }, MODEL_CHANGE: { color: "#6b7280", mark: "◆" }, METHOD_CHANGE: { color: "#6b7280", mark: "◆" }, NOTE: { color: "#2563eb", mark: "●" },
};

/** Weekly mention rate with its range band, plus fix / model / method annotation pins. */
export function TrendChart({ metrics, annotations }: { metrics: MetricPoint[]; annotations: Annotation[] }) {
  const engines = useMemo(() => ["ALL", ...[...new Set(metrics.map((m) => m.engine).filter(Boolean))] as string[]], [metrics]);
  const [engine, setEngine] = useState("ALL");
  const data = useMemo(() => metrics
    .filter((m) => (engine === "ALL" ? m.engine === null : m.engine === engine))
    .map((m) => ({
      t: new Date(m.computedAt).getTime(),
      rate: m.n >= 10 && m.mentionRate != null ? Math.round(m.mentionRate * 1000) / 10 : null,
      band: m.n >= 10 && m.rangeLow != null && m.rangeHigh != null ? [Math.round(m.rangeLow * 1000) / 10, Math.round(m.rangeHigh * 1000) / 10] : null,
      n: m.n,
    })), [metrics, engine]);
  if (!data.length) return <p className="text-sm text-muted-foreground">The trend appears after the first measurement run.</p>;
  const minT = data[0].t, maxT = data[data.length - 1].t;
  const pins = annotations.map((a) => ({ ...a, t: new Date(a.at).getTime() })).filter((a) => a.t >= minT - 86400_000 && a.t <= maxT + 86400_000);
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1">
        {engines.map((e) => (
          <button key={e} onClick={() => setEngine(e)} className={`rounded-full border px-2.5 py-0.5 text-xs ${engine === e ? "border-primary bg-primary/10 text-foreground" : "border-[var(--glass-border)] text-muted-foreground"}`}>{LABEL[e] ?? e}</button>
        ))}
      </div>
      <div className="h-56 w-full" role="img" aria-label="Mention rate over time with range band and annotations">
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ top: 18, right: 12, bottom: 0, left: -16 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.08} />
            <XAxis dataKey="t" type="number" domain={[minT, maxT === minT ? minT + 86400_000 : maxT]} scale="time" tickFormatter={(t) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} fontSize={11} stroke="currentColor" strokeOpacity={0.4} />
            <YAxis unit="%" fontSize={11} stroke="currentColor" strokeOpacity={0.4} domain={[0, "auto"]} />
            <Tooltip
              labelFormatter={(t) => new Date(Number(t)).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
              formatter={((v: unknown, name: string) => (name === "band" && Array.isArray(v) ? [`${v[0]}–${v[1]}%`, "range"] : [`${v}%`, "mention rate"])) as never}
            />
            <Area dataKey="band" stroke="none" fill="var(--primary)" fillOpacity={0.15} isAnimationActive={false} connectNulls />
            <Line dataKey="rate" stroke="var(--primary)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} connectNulls />
            {pins.map((p, i) => (
              <ReferenceLine key={i} x={p.t} stroke={PIN[p.kind]?.color ?? "#6b7280"} strokeDasharray="4 3"
                label={{ value: `${PIN[p.kind]?.mark ?? "●"} ${p.label.slice(0, 28)}`, position: "insideTopLeft", fontSize: 10, fill: PIN[p.kind]?.color ?? "#6b7280" }} />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">Weekly points with 90% range band. ▲ fix published · ◆ model or method change · ● note. Annotations show timing, not cause.</p>
    </div>
  );
}
