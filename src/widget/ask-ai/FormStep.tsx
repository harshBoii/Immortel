/** @jsxImportSource preact */
import { useEffect, useRef } from "preact/hooks";
import type { FormDef, FormField } from "./types";

export type FormState = {
  def: FormDef;
  step: number;
  dir: "fwd" | "back";
  values: Record<string, string | string[]>;
  errors: Record<string, string>;
  trigger: string;
  openedAt: number;
  prefilled: string[];
  busy: boolean;
  lastField: string | null;
};

const CODES = ["+91", "+1", "+44", "+971", "+65", "+61", "+49", "+33"];

export function defaultCountryCode(): string {
  const lang = (navigator.language || "").toUpperCase();
  if (lang.endsWith("-US") || lang.endsWith("-CA")) return "+1";
  if (lang.endsWith("-GB")) return "+44";
  if (lang.endsWith("-AE")) return "+971";
  if (lang.endsWith("-SG")) return "+65";
  if (lang.endsWith("-AU")) return "+61";
  return "+91";
}

/** Client-side checks mirror the server (the server re-validates everything). */
export function validate(fields: FormField[], values: Record<string, string | string[]>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = values[f.key];
    const empty = v == null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length);
    if (empty) { if (f.required) errors[f.key] = "Required"; continue; }
    if (f.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v))) errors[f.key] = "Enter a valid email";
    if (f.type === "phone" && String(v).replace(/\D/g, "").length < 8) errors[f.key] = "Enter a valid phone number";
  }
  const keys = fields.map((f) => f.key);
  if (keys.includes("phone") && keys.includes("email") && !values.phone && !values.email && !Object.keys(errors).length) errors.phone = "Add a phone number or an email";
  return errors;
}

function Field({ f, value, error, prefilled, onChange, onFocus }: {
  f: FormField; value: string | string[] | undefined; error?: string; prefilled: boolean;
  onChange: (v: string | string[]) => void; onFocus: () => void;
}) {
  const id = `ia-f-${f.key}`;
  const hint = prefilled ? <span class="hint">From your chat ✎</span> : !f.required && !f.pii ? null : null;
  if (f.type === "chips" || f.type === "multichips") {
    const multi = f.type === "multichips";
    const sel = Array.isArray(value) ? value : value ? [value] : [];
    return (
      <div class="field" role={multi ? "group" : "radiogroup"} aria-labelledby={`${id}-l`}>
        <span class="lbl" id={`${id}-l`}>{f.label}{hint}</span>
        <div class="chips">
          {(f.options ?? []).map((o, i) => {
            const on = sel.includes(o);
            return (
              <button key={o} type="button" class="chip" data-field={f.key} {...(multi ? { "aria-pressed": on } : { role: "radio", "aria-checked": on })}
                tabIndex={multi || on || (!sel.length && i === 0) ? 0 : -1}
                onFocus={onFocus}
                onClick={() => onChange(multi ? (on ? sel.filter((x) => x !== o) : [...sel, o]) : o)}>
                {o}
              </button>
            );
          })}
        </div>
        {error ? <div class="err" role="alert">{error}</div> : null}
      </div>
    );
  }
  if (f.type === "phone") {
    const raw = typeof value === "string" ? value : "";
    const m = raw.match(/^(\+\d{1,3})\s?(.*)$/);
    const code = m ? m[1] : defaultCountryCode();
    const num = m ? m[2] : raw;
    return (
      <div class="field">
        <label for={id}>{f.label}{hint}</label>
        <div class="phone">
          <select aria-label="Country code" value={code} onChange={(e) => onChange(`${(e.target as HTMLSelectElement).value} ${num}`.trim())}>
            {[...new Set([code, ...CODES])].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input id={id} data-field={f.key} type="tel" inputMode="tel" autoComplete="tel-national" placeholder={f.placeholder?.replace(/^\+\d+\s?/, "") ?? ""} value={num}
            aria-invalid={!!error} onFocus={onFocus} onInput={(e) => { const v = (e.target as HTMLInputElement).value; onChange(v ? `${code} ${v}` : ""); }} />
        </div>
        {error ? <div class="err" role="alert">{error}</div> : null}
      </div>
    );
  }
  if (f.type === "select") {
    return (
      <div class="field">
        <label for={id}>{f.label}{hint}</label>
        <select id={id} data-field={f.key} value={typeof value === "string" ? value : ""} onFocus={onFocus} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>
          <option value="">Choose…</option>
          {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        {error ? <div class="err" role="alert">{error}</div> : null}
      </div>
    );
  }
  const type = f.type === "email" ? "email" : "text";
  const ac = f.key === "name" ? "name" : f.type === "email" ? "email" : "on";
  return (
    <div class="field">
      <label for={id}>{f.label}{hint}</label>
      <input id={id} data-field={f.key} type={type} inputMode={f.type === "email" ? "email" : "text"} autoComplete={ac} placeholder={f.placeholder ?? ""}
        value={typeof value === "string" ? value : ""} aria-invalid={!!error} onFocus={onFocus} onInput={(e) => onChange((e.target as HTMLInputElement).value)} />
      {error ? <div class="err" role="alert">{error}</div> : null}
    </div>
  );
}

/** One step of a form, rendered as a card in the dock. Enter = next, Esc = back to chat. */
export function FormCard({ form, brand, onChange, onFocusField, onNext, onBack, onSkip, onBackToChat }: {
  form: FormState; brand: string;
  onChange: (key: string, v: string | string[]) => void; onFocusField: (key: string) => void;
  onNext: () => void; onBack: () => void; onSkip: () => void; onBackToChat: () => void;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const step = form.def.steps[form.step];
  const last = form.step === form.def.steps.length - 1;
  useEffect(() => {
    // Focus the first empty field of the new step (after the slide starts).
    const id = requestAnimationFrame(() => {
      const root = ref.current;
      if (!root) return;
      const empty = step.fields.find((f) => { const v = form.values[f.key]; return v == null || v === "" || (Array.isArray(v) && !v.length); });
      const target = root.querySelector<HTMLElement>(`[data-field="${(empty ?? step.fields[0]).key}"]`);
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [form.def.id, form.step]); // eslint-disable-line react-hooks/exhaustive-deps

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onBackToChat(); }
    if (e.key === "Enter" && !(e.target instanceof HTMLTextAreaElement) && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); onNext(); }
  }
  return (
    <form class="form-card" ref={ref} onKeyDown={onKey} onSubmit={(e) => { e.preventDefault(); onNext(); }} aria-label={form.def.label} data-testid="form-card">
      <div class="form-hd">
        <span><b>From {brand}</b> · {form.def.label}</span>
        {form.def.steps.length > 1 ? <span aria-label={`Step ${form.step + 1} of ${form.def.steps.length}`}>step {form.step + 1} of {form.def.steps.length}</span> : null}
      </div>
      <div class={`step ${form.dir === "back" ? "back" : ""}`} key={form.step} data-testid={`form-step-${form.step}`}>
        {step.title ? <p style="margin:0 0 8px;font-size:13px">{step.title}</p> : null}
        {step.fields.map((f) => (
          <Field key={f.key} f={f} value={form.values[f.key]} error={form.errors[f.key]} prefilled={form.prefilled.includes(f.key)}
            onChange={(v) => onChange(f.key, v)} onFocus={() => onFocusField(f.key)} />
        ))}
        {step.note ? <p class="form-note">{step.note}</p> : null}
      </div>
      <div class="form-actions">
        {form.def.steps.length > 1 ? <span class="dots left" aria-hidden="true">{form.def.steps.map((_, i) => <i key={i} class={i <= form.step ? "on" : ""} />)}</span> : <span class="left" />}
        {form.step > 0 ? <button type="button" class="btn" onClick={onBack}>← Back</button> : <button type="button" class="btn link" onClick={onBackToChat} data-testid="back-to-chat">Back to chat</button>}
        <button type="button" class="btn" onClick={onSkip} data-testid="form-skip">Skip</button>
        <button type="submit" class="btn primary" disabled={form.busy} data-testid="form-next">{form.busy ? "Sending…" : last ? `Send to ${brand}` : "Next →"}</button>
      </div>
    </form>
  );
}
