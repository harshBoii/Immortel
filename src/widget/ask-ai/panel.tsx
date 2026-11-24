/** @jsxImportSource preact */
/**
 * Ask AI panel (lazy ESM chunk, Preact). Budget: ≤ 60 KB gzipped.
 * Engine answers are shown unedited. Follow-ups go to the engines (via Immortel's engine service,
 * which strips personal data). Anything the visitor enters goes through a form step that grows out
 * of the composer in place — contact data is posted only to /form, never into the chat.
 */
import { render } from "preact";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { PANEL_CSS } from "./styles";
import { FormCard, validate, type FormState } from "./FormStep";
import type { AnswerCard, Ctx, FormDef } from "./types";

type Item =
  | { id: number; kind: "visitor"; text: string }
  | { id: number; kind: "engine"; engine: string; label: string; status: "loading" | "done" | "error"; text: string; sources: Array<{ url: string; title: string; domain: string }> }
  | { id: number; kind: "brand"; text: string; sub?: string }
  | { id: number; kind: "note"; text: string }
  | { id: number; kind: "offer"; formId: string; label: string; message: string; prefill: Record<string, string>; trigger: string; resolved: boolean }
  | { id: number; kind: "receipt"; text: string }
  | { id: number; kind: "limit"; text: string; links: Array<{ label: string; url: string | null }> };

type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type NewItem = DistOmit<Item, "id"> & { id?: number };

let seq = 1;
const nid = () => seq++;
const REDACT_LABEL: Record<string, string> = { email: "email", phone: "phone number", name: "name", "tax id": "tax ID", "card number": "card number", "id number": "ID number" };

function ago(iso: string | null): string {
  if (!iso) return "";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 2) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return new Date(iso).toLocaleDateString();
}
const clean = (t: string) => t.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#{1,4}\s+/gm, "").replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1").trim();

function forgetDef(brand: string): FormDef {
  return {
    id: "forget", label: "Delete my data", receipt: "Deletion requested", thankYou: "",
    steps: [
      { title: `Delete your chats and details shared with ${brand}`, fields: [{ key: "email", label: "Email you used", type: "email", required: true, pii: true }] },
      { title: "Enter the 6-digit code we emailed you", fields: [{ key: "code", label: "Code", type: "text", required: true }] },
    ],
  };
}

async function post<T>(ctx: Ctx, path: string, body: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(`${ctx.base}/api/public/ask-ai/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: ctx.key, ...body }) });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

function Card({ c, ctx }: { c: AnswerCard; ctx: Ctx }) {
  const [more, setMore] = useState(false);
  const text = clean(c.text);
  const long = text.length > 520;
  return (
    <article class="card" data-testid="answer-card">
      <h3>{c.label} <span class="api">(API)</span></h3>
      {c.status !== "OK" ? <p class="meta">This engine is unavailable right now.</p> : (
        <>
          <div class="ans">{long && !more ? text.slice(0, 520) + "…" : text}</div>
          {long ? <button class="btn link" onClick={() => setMore(!more)}>{more ? "Show less" : "Show more"}</button> : null}
          <p class="meta">
            {c.stats.runs ? `Named in ${c.stats.named} of ${c.stats.runs} runs · ` : ""}{c.sources.length} source{c.sources.length === 1 ? "" : "s"}
            {c.stale ? ` · answer from ${c.generatedAt ? new Date(c.generatedAt).toLocaleDateString() : "earlier"}` : c.generatedAt ? ` · ${ago(c.generatedAt)}` : ""}
          </p>
          {c.sources.length ? (
            <details><summary class="meta" style="cursor:pointer">Sources</summary>
              <ol class="srcs">{c.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener nofollow">{s.title || s.domain}</a></li>)}</ol>
            </details>
          ) : null}
        </>
      )}
      {c.openUrl ? <a class="btn" style="align-self:flex-start;text-decoration:none" href={c.openUrl} target="_blank" rel="noopener" onClick={() => ctx.track("open_in_engine", { engine: c.engine })}>Open in {c.label} ↗</a> : null}
    </article>
  );
}

function App({ ctx, register, host }: { ctx: Ctx; register: (open: (qid: string) => void) => void; host: HTMLElement }) {
  const cfg = ctx.config;
  const brand = cfg.brandName;
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState<{ id: string; text: string } | null>(null);
  const [session, setSession] = useState<{ id: string; optInRequired: boolean } | null>(null);
  const [cards, setCards] = useState<AnswerCard[] | null>(null);
  const [cardsError, setCardsError] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [engines, setEngines] = useState<string[]>(cfg.followUpEngines.slice(0, Math.min(2, cfg.limits.maxEnginesPerMsg)).map((e) => e.engine));
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [optedOut, setOptedOut] = useState(ctx.optedOut);
  const [live, setLive] = useState("");
  const [dockH, setDockH] = useState<number | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const formValues = useRef<Record<string, Record<string, string | string[]>>>({});
  const sessionRef = useRef<typeof session>(null);
  sessionRef.current = session;

  const push = useCallback((it: NewItem) => {
    const item = { ...it, id: it.id ?? nid() } as Item;
    setItems((xs) => [...xs, item]);
    return item.id;
  }, []);
  const patch = useCallback((id: number, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.id === id ? ({ ...x, ...p } as Item) : x))), []);

  // Keep the thread pinned to the bottom when content or the dock height changes.
  const pin = useCallback(() => { const b = bodyRef.current; if (b) b.scrollTop = b.scrollHeight; }, []);
  useEffect(() => { pin(); }, [items, dockH, pin]);

  // Dock height follows its content: the composer ⇄ form card morph animates via CSS height transition.
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const measure = () => setDockH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [form?.def.id, form === null]);

  // Mobile: keep the dock above the on-screen keyboard.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const upd = () => panelRef.current?.style.setProperty("--ia-vvh", `${vv.height}px`);
    upd();
    vv.addEventListener("resize", upd);
    return () => vv.removeEventListener("resize", upd);
  }, []);

  const startSession = useCallback(async (qid: string | null, opts: { optedIn?: boolean; optedOut?: boolean } = {}) => {
    const res = await post<{ sessionId: string; optedOut: boolean; optInRequired: boolean; error?: string }>(ctx, "session", {
      visitorId: ctx.visitorId, pageUrl: location.href, referrer: document.referrer, locale: navigator.language, questionId: qid,
      optedOut: opts.optedOut ?? optedOut, optedIn: opts.optedIn,
    });
    if (!res.ok) throw new Error(res.data.error || "Could not start");
    setSession({ id: res.data.sessionId, optInRequired: res.data.optInRequired });
    if (res.data.optedOut) setOptedOut(true);
    return res.data.sessionId;
  }, [ctx, optedOut]);

  const openQuestion = useCallback(async (qid: string) => {
    const q = cfg.questions.find((x) => x.id === qid);
    if (!q) return;
    setOpen(true);
    ctx.track("question_picked", { questionId: qid });
    if (question?.id === qid && cards) return;
    setQuestion(q);
    setCards(null);
    setCardsError(null);
    setItems([]);
    setForm(null);
    try {
      const sid = await startSession(qid);
      const res = await post<{ question: string; cards: AnswerCard[]; error?: string }>(ctx, "answers", { sessionId: sid, questionId: qid });
      if (!res.ok) throw new Error(res.data.error || "Could not load answers");
      setCards(res.data.cards);
      setLive(`Answers loaded from ${res.data.cards.filter((c) => c.status === "OK").map((c) => c.label).join(", ")}`);
    } catch (e) {
      setCardsError(e instanceof Error ? e.message : "Something went wrong");
    }
  }, [cfg.questions, ctx, question, cards, startSession]);

  useEffect(() => { register(openQuestion); }, [register, openQuestion]);
  useEffect(() => {
    if (!open) return;
    ctx.track("panel_open", {}, session?.id);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !form) setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Form steps ─────────────────────────────────────────────────────────────
  const openForm = useCallback(async (formId: string, trigger: string, prefill: Record<string, string> = {}, offerId?: number) => {
    const def = formId === "forget" ? forgetDef(brand) : cfg.forms.find((f) => f.id === formId);
    if (!def) return;
    if (optedOut && formId !== "forget") {
      push({ kind: "note", text: `Chat saving is off, so ${brand} can't keep your details. Turn saving back on below to share them.` });
      return;
    }
    const sid = sessionRef.current?.id;
    if (sid && formId !== "forget") post(ctx, "form", { action: "open", sessionId: sid, formId, trigger });
    const keep = formValues.current[formId] ?? {};
    const pre = Object.fromEntries(Object.entries(prefill).filter(([k]) => !keep[k]));
    setForm({ def, step: 0, dir: "fwd", values: { ...pre, ...keep }, errors: {}, trigger, openedAt: Date.now(), prefilled: Object.keys(pre), busy: false, lastField: null });
    if (offerId) patch(offerId, { resolved: true } as Partial<Item>);
    setLive(`${def.label}: step 1 of ${def.steps.length}`);
  }, [brand, cfg.forms, ctx, optedOut, patch, push]);

  const closeForm = useCallback(() => {
    setForm(null);
    requestAnimationFrame(() => taRef.current?.focus({ preventScroll: true }));
  }, []);

  const skipForm = useCallback(async (backToChat = false) => {
    if (!form) return;
    // Keep what the visitor typed so reopening the form restores it (memory only, this page view).
    formValues.current[form.def.id] = form.values;
    const sid = sessionRef.current?.id;
    const filled = Object.keys(form.values).filter((k) => form.values[k] && !form.prefilled.includes(k));
    if (filled.length && form.lastField) ctx.track("field_dropoff", { formId: form.def.id, field: form.lastField, step: form.step }, sid);
    if (sid && form.def.id !== "forget") post(ctx, "form", { action: "skip", sessionId: sid, formId: form.def.id, step: form.step, trigger: form.trigger });
    setLive(backToChat ? "Back to chat" : "Skipped");
    closeForm();
  }, [form, ctx, closeForm]);

  const submitStep = useCallback(async () => {
    if (!form || form.busy) return;
    const step = form.def.steps[form.step];
    const stepValues = Object.fromEntries(step.fields.map((f) => [f.key, form.values[f.key] ?? ""]));
    const errors = validate(step.fields, stepValues as Record<string, string | string[]>);
    if (Object.keys(errors).length) { setForm({ ...form, errors }); return; }
    setForm({ ...form, busy: true, errors: {} });
    formValues.current[form.def.id] = form.values;
    const sid = sessionRef.current?.id;
    const last = form.step === form.def.steps.length - 1;

    if (form.def.id === "forget") {
      const res = await post<{ ok: boolean; errors?: Record<string, string>; deleted?: { leads: number; sessions: number } }>(ctx, "forget", {
        step: form.step === 0 ? "request" : "confirm", email: form.values.email, code: form.values.code,
      });
      if (!res.ok) { setForm({ ...form, busy: false, errors: res.data.errors ?? { email: "Please try again" } }); return; }
      if (!last) { setForm({ ...form, step: 1, dir: "fwd", busy: false, errors: {} }); return; }
      push({ kind: "receipt", text: `✓ Deleted ${res.data.deleted?.sessions ?? 0} chat(s) and ${res.data.deleted?.leads ?? 0} contact record(s)` });
      closeForm();
      return;
    }
    const res = await post<{ ok: boolean; errors?: Record<string, string>; error?: string; nextStep: number | null; receipt: string | null; thankYou: string | null }>(ctx, "form", {
      action: "submit", sessionId: sid, formId: form.def.id, step: form.step, values: stepValues, trigger: form.trigger, durationMs: Date.now() - form.openedAt, final: last,
    });
    if (!res.ok || !res.data.ok) {
      setForm({ ...form, busy: false, errors: res.data.errors ?? { [step.fields[0].key]: res.data.error ?? "Couldn't send. Your answers are kept; try again." } });
      return;
    }
    if (res.data.nextStep != null) {
      setForm({ ...form, step: res.data.nextStep, dir: "fwd", busy: false, errors: {} });
      setLive(`${form.def.label}: step ${res.data.nextStep + 1} of ${form.def.steps.length}`);
      return;
    }
    push({ kind: "receipt", text: `✓ ${res.data.receipt ?? form.def.receipt}` });
    if (res.data.thankYou) push({ kind: "brand", text: res.data.thankYou });
    setLive(`${form.def.label} sent`);
    closeForm();
  }, [form, ctx, push, closeForm]);

  // ── Follow-up chat (SSE) ──────────────────────────────────────────────────
  const send = useCallback(async () => {
    const text = draft.trim();
    const sid = sessionRef.current?.id;
    if (!text || !sid || sending || !engines.length) return;
    setSending(true);
    setDraft("");
    if (!items.some((i) => i.kind === "visitor")) ctx.track("chat_start", {}, sid);
    push({ kind: "visitor", text });
    const pending = new Map<string, number>();
    for (const e of engines) {
      const label = cfg.followUpEngines.find((x) => x.engine === e)?.label ?? e;
      pending.set(e, push({ kind: "engine", engine: e, label, status: "loading", text: "", sources: [] }));
    }
    setLive("Asking " + engines.join(", "));
    try {
      const res = await fetch(`${ctx.base}/api/public/ask-ai/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: ctx.key, sessionId: sid, text, engines }) });
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({}));
        throw new Error((d as { error?: string }).error || "Couldn't send");
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const ev = /^event: (.*)$/m.exec(block)?.[1];
          const raw = /^data: (.*)$/m.exec(block)?.[1];
          if (!ev || raw == null) continue;
          const d = JSON.parse(raw);
          if (ev === "guard" && d.redactions?.length) {
            const kinds = [...new Set((d.redactions as string[]).map((k) => REDACT_LABEL[k] ?? k))].join(", ");
            push({ kind: "note", text: `We removed your ${kinds} before sending this to the AI engines. Use “${cfg.ctas[0]?.label ?? "Talk to the team"}” to share contact details with ${brand}.` });
          } else if (ev === "declined") {
            for (const id of pending.values()) setItems((xs) => xs.filter((x) => x.id !== id));
            pending.clear();
            push({ kind: "note", text: d.message });
          } else if (ev === "engine_done") {
            const id = pending.get(d.engine);
            const p = { status: d.status === "OK" ? "done" : "error", text: d.text || d.error || "", sources: d.sources ?? [] } as Partial<Item>;
            if (id) patch(id, p); else push({ kind: "engine", engine: d.engine, label: d.label, status: d.status === "OK" ? "done" : "error", text: d.text || d.error || "", sources: d.sources ?? [] });
            pending.delete(d.engine);
          } else if (ev === "brand_note") {
            push({ kind: "brand", text: d.text, sub: "correction" });
          } else if (ev === "brand_answer") {
            push({ kind: "brand", text: d.text });
          } else if (ev === "form_offer") {
            ctx.track("form_offered", { formId: d.formId, trigger: d.trigger }, sid);
            push({ kind: "offer", formId: d.formId, label: d.label, message: d.message, prefill: d.prefill ?? {}, trigger: d.trigger ?? "offer", resolved: false });
          } else if (ev === "limit") {
            for (const id of pending.values()) setItems((xs) => xs.filter((x) => x.id !== id));
            pending.clear();
            push({ kind: "limit", text: d.reason === "budget" ? "The AI engines are busy for today on this site." : "You've reached the follow-up limit for this chat.", links: (d.continue ?? []).map((c: { label: string; url: string | null }) => ({ label: `Continue in ${c.label} ↗`, url: c.url })) });
          } else if (ev === "error") {
            push({ kind: "note", text: d.message });
          }
        }
      }
    } catch (e) {
      for (const id of pending.values()) patch(id, { status: "error", text: "Couldn't reach this engine. Try again." } as Partial<Item>);
      push({ kind: "note", text: e instanceof Error ? e.message : "Something went wrong" });
    } finally {
      for (const id of pending.values()) patch(id, { status: "error", text: "No reply from this engine." } as Partial<Item>);
      setSending(false);
      setLive("Replies received");
    }
  }, [draft, sending, engines, items, ctx, push, patch, cfg.followUpEngines, cfg.ctas, brand]);

  async function toggleSaving(next: boolean) {
    const sid = sessionRef.current?.id;
    if (!next) {
      try { localStorage.setItem("immortel_optout", "1"); localStorage.removeItem("immortel_vid"); } catch { /* blocked */ }
      if (sid) await post(ctx, "opt-out", { sessionId: sid });
      setOptedOut(true);
      setForm(null);
      push({ kind: "note", text: "Chat saving is off. Nothing from this chat is stored, and no details are shared with the team." });
    } else {
      try { localStorage.removeItem("immortel_optout"); } catch { /* blocked */ }
      setOptedOut(false);
      await startSession(question?.id ?? null, { optedOut: false, optedIn: true });
      push({ kind: "note", text: `Chat saving is on from now, so ${brand} can follow up.` });
    }
  }

  const remaining = cfg.limits.maxMsgsPerChat - items.filter((i) => i.kind === "visitor").length;
  const okCards = cards?.filter((c) => c.status === "OK") ?? [];
  const newest = okCards.map((c) => c.generatedAt).filter(Boolean).sort().pop() ?? null;
  const optIn = session?.optInRequired;

  return (
    <div ref={panelRef} class={`ia-panel ${open ? "open" : ""}`} role="dialog" aria-modal="false" aria-label={`Ask AI about ${brand}`} data-testid="ask-ai-panel" aria-hidden={!open}>
      <div class="sr" aria-live="polite">{live}</div>
      <div class="hd">
        <h2>{question?.text ?? `Ask AI about ${brand}`}</h2>
        <div class="ctas">{cfg.ctas.map((c) => <button key={c.formId} class="btn" onClick={() => openForm(c.formId, "cta")} data-testid={`cta-${c.formId}`}>{c.label}</button>)}</div>
        <button class="x" onClick={() => setOpen(false)} aria-label="Close">✕</button>
      </div>
      <div class="body" ref={bodyRef}>
        <p class="status"><span class="dot" />From official APIs · not a live view of the apps{newest ? ` · generated ${ago(newest)}` : ""}</p>
        {cardsError ? <p class="meta">{cardsError}</p> : !cards ? (
          <div class="cards">{cfg.engines.map((e) => <div key={e.engine} class="card" aria-busy="true"><h3>{e.label} <span class="api">(API)</span></h3><div class="skel" /><div class="skel" style="width:80%" /><div class="skel" style="width:60%" /></div>)}</div>
        ) : <div class="cards">{cards.map((c) => <Card key={c.engine} c={c} ctx={ctx} />)}</div>}

        <div class="fu">
          <div class="fu-hd">
            <span>Follow up · sending to:</span>
            {cfg.followUpEngines.map((e) => {
              const on = engines.includes(e.engine);
              return <button key={e.engine} class="chip" aria-pressed={on} data-testid={`engine-${e.engine}`} onClick={() => {
                ctx.track("engine_tab", { engine: e.engine, on: !on }, session?.id);
                setEngines((xs) => on ? (xs.length > 1 ? xs.filter((x) => x !== e.engine) : xs) : xs.length >= cfg.limits.maxEnginesPerMsg ? [...xs.slice(1), e.engine] : [...xs, e.engine]);
              }}>{e.label}{on ? " ✓" : ""}</button>;
            })}
          </div>
          <div class="thread" data-testid="thread">
            {items.map((it) => {
              if (it.kind === "visitor") return <div key={it.id} class="msg v">{it.text}</div>;
              if (it.kind === "engine") return (
                <div key={it.id} class="msg e" data-testid="engine-reply">
                  <div class="who">{it.label} (API · live)</div>
                  {it.status === "loading" ? <span class="typing" aria-label="thinking"><i /><i /><i /></span> : <div class="ans">{clean(it.text)}</div>}
                  {it.sources.length ? <p class="meta">{it.sources.slice(0, 4).map((s, k) => <span key={s.url}>{k ? " · " : ""}<a href={s.url} target="_blank" rel="noopener nofollow" style="color:inherit">{s.domain}</a></span>)}</p> : null}
                </div>
              );
              if (it.kind === "brand") return <div key={it.id} class="msg b"><div class="who">From {brand}{it.sub ? ` · ${it.sub}` : ""}</div>{it.text}</div>;
              if (it.kind === "note") return <div key={it.id} class="msg n">{it.text}</div>;
              if (it.kind === "receipt") return <div key={it.id} class="msg r" data-testid="receipt">{it.text}</div>;
              if (it.kind === "limit") return <div key={it.id} class="msg n">{it.text} {it.links.map((l) => l.url ? <a key={l.label} class="btn" style="text-decoration:none;margin:4px 4px 0 0;display:inline-block" href={l.url} target="_blank" rel="noopener">{l.label}</a> : null)}</div>;
              return (
                <div key={it.id} class="msg b" data-testid="form-offer">
                  <div class="who">From {brand}</div>{it.message}
                  {!it.resolved ? <div class="offer-actions">
                    <button class="btn primary" onClick={() => openForm(it.formId, it.trigger, it.prefill, it.id)} data-testid="offer-accept">{it.label}</button>
                    <button class="btn" onClick={() => { patch(it.id, { resolved: true } as Partial<Item>); const sid = session?.id; if (sid) post(ctx, "form", { action: "skip", sessionId: sid, formId: it.formId, step: 0, trigger: it.trigger }); }}>Not now</button>
                  </div> : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div class="dock" style={dockH != null ? `height:${dockH}px` : undefined} data-testid="dock">
        <div class="dock-inner" ref={innerRef} key={form ? `form-${form.def.id}` : "composer"}>
          {form ? (
            <FormCard
              form={form} brand={brand}
              onChange={(k, v) => setForm((f) => (f ? { ...f, values: { ...f.values, [k]: v }, errors: { ...f.errors, [k]: "" }, prefilled: f.prefilled.filter((x) => x !== k) } : f))}
              onFocusField={(k) => setForm((f) => (f ? { ...f, lastField: k } : f))}
              onNext={submitStep}
              onBack={() => setForm((f) => (f ? { ...f, step: Math.max(0, f.step - 1), dir: "back", errors: {} } : f))}
              onSkip={() => skipForm(false)}
              onBackToChat={() => skipForm(true)}
            />
          ) : (
            <div class="composer">
              <textarea ref={taRef} rows={1} value={draft} placeholder={remaining > 0 ? "Ask a follow-up…" : "Follow-up limit reached"} aria-label="Ask a follow-up"
                disabled={remaining <= 0} data-testid="composer"
                onInput={(e) => setDraft((e.target as HTMLTextAreaElement).value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
              <button class="btn primary" onClick={send} disabled={sending || !draft.trim() || remaining <= 0} data-testid="send">{sending ? "…" : "Send"}</button>
            </div>
          )}
        </div>
      </div>
      <div class="ft">
        <span>{optIn && optedOut ? `Chats aren't saved unless you allow it.` : cfg.notice.text}</span>
        {optedOut
          ? <button class="btn link" onClick={() => toggleSaving(true)} data-testid="saving-on">{optIn ? `Save this chat so ${brand} can follow up` : "Turn saving back on"}</button>
          : <button class="btn link" onClick={() => toggleSaving(false)} data-testid="opt-out">Don&apos;t save my chat</button>}
        <button class="btn link" onClick={() => openForm("forget", "forget")}>Forget me</button>
      </div>
    </div>
  );
}

export function createPanel(shadow: ShadowRoot, ctx: Ctx, host: HTMLElement) {
  const style = document.createElement("style");
  style.textContent = PANEL_CSS;
  const mount = document.createElement("div");
  shadow.append(style, mount);
  let opener: ((qid: string) => void) | null = null;
  const pending: string[] = [];
  render(<App ctx={ctx} host={host} register={(fn) => { opener = fn; while (pending.length) fn(pending.shift()!); }} />, mount);
  return { open(qid: string) { if (opener) opener(qid); else pending.push(qid); } };
}
