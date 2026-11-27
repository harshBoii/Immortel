"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { btn, btnPrimary } from "./ui";

export function DigestButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button className={btn} disabled={busy} onClick={async () => {
        setBusy(true);
        const res = await fetch("/api/ask-ai/digest", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        const d = await res.json();
        setBusy(false);
        setMsg(res.ok ? (d.digest ? "Digest updated" : "No chats in this period yet") : d.error);
        router.refresh();
      }}>{busy ? "Summarising…" : "Refresh digest"}</button>
      {msg ? <span className="text-xs text-muted-foreground">{msg}</span> : null}
    </span>
  );
}

export function ChatActions({ sessionId, canCall }: { sessionId: string; canCall: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  async function call() {
    setBusy("call");
    const res = await fetch(`/api/ask-ai/conversations/${sessionId}/call`, { method: "POST" });
    const d = await res.json();
    setBusy(null);
    if (!res.ok) return setMsg(d.error);
    router.push(d.next);
  }
  async function summarize() {
    setBusy("sum");
    const res = await fetch(`/api/ask-ai/conversations/${sessionId}/summarize`, { method: "POST" });
    setBusy(null);
    if (!res.ok) setMsg((await res.json()).error);
    router.refresh();
  }
  async function del() {
    if (!confirm("Delete this chat and the Ask AI lead it created? This can't be undone.")) return;
    await fetch(`/api/ask-ai/conversations/${sessionId}`, { method: "DELETE" });
    router.push("/ask-ai/conversations");
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button className={btnPrimary} onClick={call} disabled={!canCall || !!busy} title={canCall ? "" : "Visitor hasn't shared a phone number"}>{busy === "call" ? "Starting call…" : "Call with Immortel AI"}</button>
      <button className={btn} onClick={summarize} disabled={!!busy}>{busy === "sum" ? "Summarising…" : "Re-summarise"}</button>
      <a className={btn} href={`/api/ask-ai/export?kind=chats`}>Export</a>
      <button className={btn} onClick={del}>Delete</button>
      {msg ? <span className="text-xs text-red-600">{msg}</span> : null}
    </span>
  );
}
