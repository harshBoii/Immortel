"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, btn, btnPrimary, input, utcStamp } from "./ui";
import { AllowedDomains } from "./AllowedDomains";
import type { BlockedOrigin } from "@/lib/askai/domains";

type Site = {
  id: string; name: string; domains: string[]; siteKey: string; setupToken: string | null; status: string; engines: string[]; followUpEngines: string[];
  maxEnginesPerMsg: number; maxMsgsPerChat: number; maxChatsPerDay: number; cacheHours: number; dailyCallBudget: number; topicGuard: string;
  consentMode: string; strictRegions: string[]; noticeText: string | null; icpDescription: string | null; tone: string | null; alertRecipients: string[];
  qualification: Array<{ key: string; label: string; options: string[]; required?: boolean }>; ctas: Array<{ formId: string; label: string }>;
  themeVersions: ThemeVersion[]; currentTheme: number; placement: { found?: string; anchor?: string | null }; lastSeenAt: string | null; lastSeenUrl: string | null;
  blockedOrigins: BlockedOrigin[];
};
type ThemeVersion = { status?: string; fontFamily?: string; text?: string; background?: string; accent?: string; border?: string; muted?: string; radius?: number; detectedAt?: string };
const ENGINES: Array<[string, string]> = [["CHATGPT", "ChatGPT"], ["PERPLEXITY", "Perplexity"], ["GEMINI", "Gemini"], ["CLAUDE", "Claude"]];
const STEPS = ["Install", "Placement & theme", "Questions & engines", "Follow-ups, forms & consent"];

export function WidgetSetup({ site: initial, appUrl, footerQuestions, available }: { site: Site; appUrl: string; footerQuestions: Array<{ id: string; query: string }>; available: string[] }) {
  const router = useRouter();
  const [site, setSite] = useState(initial);
  const [step, setStep] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [qual, setQual] = useState(JSON.stringify(site.qualification?.length ? site.qualification : [
    { key: "size", label: "Team size", options: ["Just me", "2–10", "11–50", "50+"], required: true },
    { key: "timeline", label: "Timeline", options: ["This month", "1–3 months", "Just exploring"], required: true },
  ], null, 2));
  const snippet = `<script src="${appUrl}/widget/ask-ai.js" data-site-key="${site.siteKey}" async></script>`;
  const proposed = site.themeVersions.map((t, i) => ({ ...t, i })).reverse();

  async function save(data: Record<string, unknown>): Promise<boolean> {
    setSaving(true);
    setMsg("Saving…");
    const res = await fetch(`/api/ask-ai/sites/${site.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).finally(() => setSaving(false));
    const d = await res.json();
    if (!res.ok) return setMsg(d.error ?? "Could not save"), false;
    setSite(d.site);
    setMsg("Saved");
    router.refresh();
    return true;
  }
  const toggle = (list: string[], e: string) => (list.includes(e) ? list.filter((x) => x !== e) : [...list, e]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {STEPS.map((s, i) => (
          <button key={s} onClick={() => setStep(i)} className={`rounded-full border px-3 py-1 text-xs ${step === i ? "border-primary bg-primary/10 text-foreground" : "border-[var(--glass-border)] text-muted-foreground"}`}>{i + 1}. {s}</button>
        ))}
        <span className="ml-auto flex items-center gap-2 text-xs">
          <Badge tone={site.status === "LIVE" ? "good" : site.status === "PAUSED" ? "warn" : "neutral"}>{site.status.toLowerCase()}</Badge>
          {site.status !== "LIVE" ? <button className={btnPrimary} disabled={saving} onClick={() => save({ status: "LIVE" })}>Go live</button> : <button className={btn} disabled={saving} onClick={() => save({ status: "PAUSED" })}>Pause</button>}
          <a className={btn} href={`/widget/preview.html?key=${site.siteKey}`} target="_blank" rel="noreferrer">Preview</a>
        </span>
      </div>
      {msg ? <p className="text-xs text-muted-foreground" role="status">{msg}</p> : null}

      {step === 0 ? (
        <div className="space-y-3 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4 text-sm">
          <p><b>Any site (WordPress, Framer, Webflow, custom):</b> paste this once in the site-wide footer / custom code area.</p>
          <pre className="overflow-x-auto rounded-lg bg-background/70 p-3 text-xs" data-testid="snippet">{snippet}</pre>
          <button className={btn} onClick={() => navigator.clipboard?.writeText(snippet)}>Copy</button>
          <p><b>WordPress plugin:</b> <a className="underline" href="/api/public/wordpress-plugin">download</a>, install, then paste your site key <code className="rounded bg-background/70 px-1">{site.siteKey}</code> in Settings → Immortel Ask AI. Adds the footer block, JSON-LD, llms.txt and AI-bot visit logs.</p>
          <p className="text-muted-foreground"><b>Framer:</b> Site settings → Code → Add script, placement “End of &lt;body&gt;”, all pages. <b>Webflow:</b> Site settings → Custom code → Footer code. Native apps for both are on the roadmap.</p>
          <AllowedDomains domains={site.domains} blocked={site.blockedOrigins ?? []} save={save} saving={saving} />
          <p className="text-xs">{site.lastSeenAt ? <Badge tone="good">✓ Row seen on {site.lastSeenUrl ?? "your site"} · {utcStamp(site.lastSeenAt)}</Badge> : <Badge tone="warn">{site.blockedOrigins?.length ? "Not seen on an allowed domain yet — see the blocked domains above" : "Not seen on your site yet"}</Badge>}</p>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="space-y-3 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4 text-sm">
          <p>Open your site in setup mode. The widget reads your fonts, colours and radius, finds the footer, and sends a proposed theme here.</p>
          {site.domains[0] && site.setupToken ? <a className={btnPrimary} href={`https://${site.domains[0]}/?immortel_setup=${site.setupToken}`} target="_blank" rel="noreferrer">Open {site.domains[0]} in setup mode</a> : null}
          <p className="text-xs text-muted-foreground">Placement: {site.placement?.anchor ? `anchor “${site.placement.anchor}”` : site.placement?.found ? `found ${site.placement.found}` : "automatic (footer element, else end of page)"}. Set <code>data-anchor=&quot;#my-footer&quot;</code> on the script tag to choose the exact spot.</p>
          {!proposed.length ? <p className="text-xs text-muted-foreground">No theme detected yet — the widget uses a neutral theme until then.</p> : (
            <div className="space-y-2">
              {proposed.slice(0, 3).map((t) => (
                <div key={t.i} className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--glass-border)] p-2 text-xs">
                  <span className="flex gap-1">{(["text", "background", "accent", "border"] as const).map((k) => t[k] ? <span key={k} title={`${k}: ${t[k]}`} className="inline-block h-5 w-5 rounded border" style={{ background: t[k] }} /> : null)}</span>
                  <span className="max-w-[260px] truncate" style={{ fontFamily: t.fontFamily }}>{t.fontFamily ?? "font: inherit"}</span>
                  <span>radius {t.radius ?? "—"}px</span>
                  <Badge tone={t.status === "accepted" && site.currentTheme === t.i ? "good" : "neutral"}>{site.currentTheme === t.i && t.status === "accepted" ? "in use" : t.status}</Badge>
                  {site.currentTheme !== t.i || t.status !== "accepted" ? <button className={btn} onClick={() => save({ acceptTheme: t.i })}>Use this theme</button> : null}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {step === 2 ? (
        <div className="space-y-3 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4 text-sm">
          <p><b>Footer questions</b> ({footerQuestions.length}/6) — managed in <a className="underline" href="/visibility/prompts">Prompts</a> (tick “Footer”). They&apos;re tracked weekly, which also keeps the widget&apos;s answers fresh.</p>
          <ul className="list-disc pl-5 text-xs">{footerQuestions.map((q) => <li key={q.id}>{q.query}</li>)}</ul>
          <p><b>Engines shown</b></p>
          <div className="flex flex-wrap gap-3">{ENGINES.map(([e, l]) => <label key={e} className={`flex items-center gap-1.5 text-xs ${available.includes(e) ? "" : "opacity-50"}`}><input type="checkbox" disabled={!available.includes(e)} checked={site.engines.includes(e)} onChange={() => save({ engines: toggle(site.engines, e) })} />{l}{available.includes(e) ? "" : " (no API key)"}</label>)}</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="text-xs">Answer cache (hours)<input type="number" className={input} defaultValue={site.cacheHours} onBlur={(e) => save({ cacheHours: Number(e.target.value) })} /></label>
            <label className="text-xs">Fresh engine calls / day<input type="number" className={input} defaultValue={site.dailyCallBudget} onBlur={(e) => save({ dailyCallBudget: Number(e.target.value) })} /></label>
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="space-y-4 rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4 text-sm">
          <div>
            <p><b>Follow-up engines</b> — visitors&apos; follow-up questions go to these engines through their APIs (personal details are removed first).</p>
            <div className="mt-1 flex flex-wrap gap-3">{ENGINES.map(([e, l]) => <label key={e} className={`flex items-center gap-1.5 text-xs ${available.includes(e) ? "" : "opacity-50"}`}><input type="checkbox" disabled={!available.includes(e)} checked={site.followUpEngines.includes(e)} onChange={() => save({ followUpEngines: toggle(site.followUpEngines, e) })} />{l}</label>)}</div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="text-xs">Max engines per message<input type="number" className={input} defaultValue={site.maxEnginesPerMsg} onBlur={(e) => save({ maxEnginesPerMsg: Number(e.target.value) })} /></label>
            <label className="text-xs">Max messages per chat<input type="number" className={input} defaultValue={site.maxMsgsPerChat} onBlur={(e) => save({ maxMsgsPerChat: Number(e.target.value) })} /></label>
            <label className="text-xs">Chats per visitor / day<input type="number" className={input} defaultValue={site.maxChatsPerDay} onBlur={(e) => save({ maxChatsPerDay: Number(e.target.value) })} /></label>
            <label className="text-xs">Topic guard<select className={input} defaultValue={site.topicGuard} onChange={(e) => save({ topicGuard: e.target.value })}><option value="standard">Standard</option><option value="strict">Strict</option><option value="off">Off</option></select></label>
          </div>
          <label className="block text-xs">Ideal customer (used for fit in lead scoring)<textarea className={`${input} h-16`} defaultValue={site.icpDescription ?? ""} onBlur={(e) => save({ icpDescription: e.target.value })} placeholder="e.g. Kirana stores and small retailers in India with 1–10 counters" /></label>
          <label className="block text-xs">Brand-layer tone<input className={input} defaultValue={site.tone ?? ""} onBlur={(e) => save({ tone: e.target.value })} placeholder="friendly, plain, helpful" /></label>
          <div>
            <p className="text-xs font-medium">Qualification fields (max 3 per step; shown as one-tap chips in a form step, never asked as chat)</p>
            <textarea className={`${input} mt-1 h-40 font-mono text-[11px]`} value={qual} onChange={(e) => setQual(e.target.value)} aria-label="Qualification fields JSON" />
            <button className={btn} onClick={() => { try { const q = JSON.parse(qual); if (!Array.isArray(q)) throw new Error(); save({ qualification: q }); } catch { setMsg("Qualification must be a JSON list of {key, label, options[], required}"); } }}>Save fields</button>
          </div>
          <label className="block text-xs">Hot-lead alert emails (comma separated)<input className={input} defaultValue={site.alertRecipients.join(", ")} onBlur={(e) => save({ alertRecipients: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} /></label>
          <div className="rounded-lg border border-[var(--glass-border)] p-3">
            <p className="text-xs font-medium">Notice &amp; consent (on by default, visitors can opt out)</p>
            <textarea className={`${input} mt-1 h-16 text-xs`} defaultValue={site.noticeText ?? "Your questions are sent to the AI engines shown, without your contact details. Chats are saved so {brand} can follow up."} onBlur={(e) => save({ noticeText: e.target.value })} aria-label="Notice text" />
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={site.consentMode === "STRICT_REGIONS"} onChange={(e) => save({ consentMode: e.target.checked ? "STRICT_REGIONS" : "DEFAULT_ON" })} /> Ask for opt-in in these regions:</label>
              <input className={`${input} w-48`} defaultValue={site.strictRegions.join(", ")} placeholder="e.g. DE, FR, GB" onBlur={(e) => save({ strictRegions: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} aria-label="Strict regions" />
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Get a legal review before launch: India&apos;s DPDP Act and the GDPR generally expect consent to be given actively.</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
