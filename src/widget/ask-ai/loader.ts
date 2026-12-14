/**
 * Ask AI footer loader (IIFE, no dependencies). Budget: ≤ 15 KB gzipped (checked in CI).
 *
 *   <script src="https://app.immortel.ai/widget/ask-ai.js" data-site-key="pk_…" async></script>
 *
 * - Renders a compact card (title + question pills) inside a Shadow DOM, reserving its height first
 *   (no layout shift). Picking a question expands the SAME card in place to a small–medium height.
 * - Finds data-anchor, else <footer>/[role=contentinfo], else the end of <body>.
 * - Fails silently: any error is reported to the events endpoint and the host page is untouched.
 * - Loads the expanded view (Preact) only when a visitor picks a question.
 */
import type { Ctx, Theme, WidgetConfig } from "./types";
import { engineLogo, hasLogo } from "./logos";

(function () {
  const script = (document.currentScript as HTMLScriptElement | null) ?? document.querySelector<HTMLScriptElement>("script[data-site-key]");
  if (!script || (window as unknown as { __floaticAskAi?: boolean }).__floaticAskAi) return;
  (window as unknown as { __floaticAskAi?: boolean }).__floaticAskAi = true;
  const key = script.dataset.siteKey || "";
  const base = new URL(script.src, location.href).origin;
  const ROW_H = 150; // compact card height incl. margins — reserved before data arrives
  const SYSTEM_FONT = `ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif`;

  const ls = {
    get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
  };
  // floatic_* keys are current; floatic_* values from before the rename are carried over (an opt-out must survive it).
  const optedOut = (ls.get("floatic_optout") ?? ls.get("immortel_optout")) === "1";
  let visitorId = optedOut ? "" : ls.get("floatic_vid") || ls.get("immortel_vid") || "";
  if (optedOut) ls.set("floatic_optout", "1");
  if (!visitorId) {
    visitorId = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, "").slice(0, 32);
  }
  if (!optedOut) ls.set("floatic_vid", visitorId);

  const queue: Array<Record<string, unknown>> = [];
  let flushT: number | undefined;
  function track(type: string, data?: Record<string, unknown>, sessionId?: string) {
    queue.push({ type, data, sessionId, visitorId });
    clearTimeout(flushT);
    flushT = window.setTimeout(flush, 800);
  }
  function flush() {
    if (!queue.length) return;
    const body = JSON.stringify({ key, pageUrl: location.href, events: queue.splice(0, 30) });
    fetch(`${base}/api/public/ask-ai/events`, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  }
  addEventListener("pagehide", flush);

  function fail(where: string, e: unknown) {
    try { track("widget_error", { where, message: String((e as Error)?.message ?? e).slice(0, 200) }); flush(); } catch { /* never throw */ }
  }

  // ── Placement ────────────────────────────────────────────────────────────
  function place(): { host: HTMLElement; found: string } {
    const host = document.createElement("div");
    host.setAttribute("data-floatic-ask-ai", "");
    host.style.cssText = `display:block;min-height:${ROW_H}px;width:100%;`;
    const anchorSel = script!.dataset.anchor;
    const anchor = anchorSel ? document.querySelector(anchorSel) : null;
    if (anchor) { anchor.appendChild(host); return { host, found: `anchor ${anchorSel}` }; }
    const footer = document.querySelector("footer, [role=contentinfo]");
    if (footer) { footer.appendChild(host); return { host, found: footer.tagName.toLowerCase() === "footer" ? "<footer>" : "[role=contentinfo]" }; }
    document.body.appendChild(host);
    return { host, found: "end of <body>" };
  }

  // ── Theme ────────────────────────────────────────────────────────────────
  function detectTheme(): Partial<Theme> {
    const body = getComputedStyle(document.body);
    const link = document.querySelector("a");
    const button = document.querySelector("button, .button, [class*=btn]");
    const heading = document.querySelector("h1, h2");
    const bg = body.backgroundColor && body.backgroundColor !== "rgba(0, 0, 0, 0)" ? body.backgroundColor : getComputedStyle(document.documentElement).backgroundColor || "#ffffff";
    return {
      fontFamily: (heading ? getComputedStyle(heading).fontFamily : body.fontFamily) || body.fontFamily,
      text: body.color, background: bg,
      accent: link ? getComputedStyle(link).color : body.color,
      muted: body.color, border: "rgba(127,127,127,0.25)",
      radius: button ? parseFloat(getComputedStyle(button).borderTopLeftRadius) || 8 : 8,
      scheme: hostDark() ? "dark" : "light",
    };
  }
  function hostDark(): boolean {
    const root = document.documentElement;
    if (root.classList.contains("dark") || root.dataset.theme === "dark" || document.body.classList.contains("dark")) return true;
    const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g);
    if (m && m.length >= 3) return (Number(m[0]) * 299 + Number(m[1]) * 587 + Number(m[2]) * 114) / 1000 < 100;
    return false;
  }
  /** First non-transparent background behind `el` (the band is transparent, so this is what visitors see). */
  function backdrop(el: Element | null): string {
    for (let n = el; n; n = n.parentElement) {
      const bg = getComputedStyle(n).backgroundColor;
      if (bg && bg !== "transparent" && !/rgba\(.*,\s*0\)$/.test(bg)) return bg;
    }
    return "#ffffff";
  }
  function isDarkColor(c: string): boolean {
    const m = c.match(/[\d.]+/g);
    return !!m && m.length >= 3 && (Number(m[0]) * 299 + Number(m[1]) * 587 + Number(m[2]) * 114) / 1000 < 110;
  }
  /**
   * Accepted theme (from setup mode) wins. Otherwise blend into the page: its body font, its text colour and
   * whatever background the band lands on — never a white box with a system font on someone else's design.
   */
  function themeVars(t: Theme, host: HTMLElement): string {
    const where = host.parentElement ?? document.body;
    const page = getComputedStyle(where);
    const bodyFont = getComputedStyle(document.body).fontFamily;
    const accepted = !!t.fontFamily && t.fontFamily !== "inherit";
    const bg = accepted ? t.background : backdrop(where);
    const dark = isDarkColor(bg);
    const text = accepted ? t.text : page.color || (dark ? "#f2f2f0" : "#141413");
    const font = (accepted ? t.fontFamily : bodyFont || page.fontFamily) || SYSTEM_FONT;
    const mix = (pct: number) => `color-mix(in srgb, ${text} ${pct}%, transparent)`;
    return `--ia-font:${font};--ia-text:${text};--ia-bg:${bg};--ia-muted:${mix(62)};` +
      `--ia-accent:${accepted ? t.accent : text};--ia-on-accent:${bg};--ia-border:${mix(16)};` +
      `--ia-hover:${mix(5)};--ia-radius:${Math.min(accepted ? t.radius : 6, 10)}px;`;
  }

  // ── Compact card ─────────────────────────────────────────────────────────
  const CARD_CSS = `
:host{all:initial;display:block}
.card{box-sizing:border-box;width:100%;font-family:var(--ia-font);color:var(--ia-text);background:transparent;
 padding:clamp(28px,4vw,48px) clamp(20px,2.75vw,48px) clamp(24px,3vw,40px);-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px 24px;flex-wrap:wrap;padding-bottom:16px;border-bottom:1px solid var(--ia-border)}
.head{display:flex;flex-direction:column;gap:4px;min-width:0}
.title{margin:0;font-size:11.5px;font-weight:500;letter-spacing:.14em;text-transform:uppercase;line-height:1.4}
.sub{margin:0;font-size:12.5px;color:var(--ia-muted);line-height:1.45}
.engines{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}
.eng{display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:500;line-height:1;letter-spacing:-.005em;padding:6px 11px 6px 8px;border:1px solid var(--ia-border);border-radius:999px;white-space:nowrap}
.eng .ia-logo{display:block}
.marks{display:inline-flex;align-items:center;flex:none;margin-top:.1em}
.mark{width:22px;height:22px;display:grid;place-items:center;border-radius:50%;background:var(--ia-bg);box-shadow:0 0 0 1px var(--ia-border);margin-left:-5px}
.mark:first-child{margin-left:0}
.right{display:flex;align-items:center;gap:14px;flex:none}
.pills{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));column-gap:clamp(16px,3vw,48px)}
.pill{box-sizing:border-box;font:inherit;font-size:clamp(15px,1.15vw,17px);font-weight:400;line-height:1.4;letter-spacing:-.005em;color:var(--ia-text);text-align:left;
 background:transparent;border:0;border-bottom:1px solid var(--ia-border);border-radius:0;padding:18px 0;margin:0;cursor:pointer;
 display:flex;align-items:flex-start;justify-content:space-between;gap:20px;width:100%;transition:color 160ms ease}
.pill .q{text-decoration:underline;text-decoration-color:transparent;text-underline-offset:4px;text-decoration-thickness:1px;transition:text-decoration-color 160ms ease}
.pill .arr{flex:none;margin-top:.3em;opacity:.55;transition:transform 200ms cubic-bezier(.2,.8,.2,1),opacity 160ms ease}
.pill:hover .q{text-decoration-color:currentColor}
.pill:hover .arr{opacity:1;transform:translate(2px,-2px)}
.pill:hover .mark{margin-left:-2px}
.mark{transition:margin-left 200ms cubic-bezier(.2,.8,.2,1)}
.pill[aria-pressed=true] .q{text-decoration-color:currentColor}
.pill[aria-pressed=true] .arr{opacity:1;transform:rotate(135deg)}
.pill:focus-visible{outline:1px solid var(--ia-text);outline-offset:4px}
.skeleton{height:${ROW_H - 24}px;margin:12px clamp(20px,3vw,48px);border-top:1px solid rgba(127,127,127,.18)}
@media (max-width:640px){.top{padding-bottom:12px}.pill{padding:15px 0}.marks{display:none}}
@media (prefers-reduced-motion:reduce){.pill,.pill .arr,.pill .q,.mark{transition:none}}`;
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  /** Thin arrow-up-right; rotates to point down while the question is open. */
  const ARROW = `<svg class="arr" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="square" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg>`;

  async function main() {
    const { host, found } = place();
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `<style>${CARD_CSS}</style><div class="skeleton" aria-hidden="true"></div>`;
    const qs = new URLSearchParams(location.search);
    const setupToken = qs.get("floatic_setup") || qs.get("immortel_setup"); // legacy links still work
    if (setupToken) {
      fetch(`${base}/api/public/ask-ai/setup`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, token: setupToken, theme: detectTheme(), placement: { found, anchor: script!.dataset.anchor || null }, pageUrl: location.href }),
      }).then((r) => {
        const b = document.createElement("div");
        b.style.cssText = "position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#141413;color:#fff;font:13px system-ui;padding:8px 14px;border-radius:8px";
        b.textContent = r.ok ? `Floatic setup: theme + placement (${found}) sent ✓ — return to the dashboard` : "Floatic setup: invalid setup link";
        document.body.appendChild(b);
      }).catch((e) => fail("setup", e));
    }
    const res = await fetch(`${base}/api/public/ask-ai/config?key=${encodeURIComponent(key)}`);
    if (!res.ok) { host.remove(); return; }
    const config = (await res.json()) as WidgetConfig;
    if (!config.questions.length || (config.status !== "LIVE" && !setupToken && !/preview\.html$/.test(location.pathname))) { host.remove(); return; }
    host.style.cssText += themeVars(config.theme, host);

    const card = document.createElement("section");
    card.className = "card";
    card.setAttribute("aria-label", `Ask AI about ${config.brandName}`);
    const engineNames = config.engines.map((e) => e.label);
    const enginesText = engineNames.length > 1 ? `${engineNames.slice(0, -1).join(", ")} and ${engineNames[engineNames.length - 1]}` : engineNames[0] ?? "AI engines";
    // Every engine a visitor can hear from: the answer engines first, then follow-up-only ones.
    const allEngines = [...config.engines, ...config.followUpEngines].filter((e, i, xs) => xs.findIndex((x) => x.engine === e.engine) === i);
    const chip = (e: { engine: string; label: string }) => `<li class="eng" title="${esc(e.label)} · official API">${engineLogo(e.engine, 15)}<span>${esc(e.label)}</span></li>`;
    const marks = config.engines.filter((e) => hasLogo(e.engine)).map((e) => `<span class="mark">${engineLogo(e.engine, 12)}</span>`).join("");
    card.innerHTML =
      `<div class="top"><div class="head"><h2 class="title"></h2><p class="sub"></p></div><ul class="engines" aria-label="AI engines">${allEngines.map(chip).join("")}</ul></div>` +
      `<div class="pills" role="group"></div><div class="slot"></div>`;
    card.querySelector(".title")!.textContent = `Ask AI about ${config.brandName}`;
    card.querySelector(".sub")!.textContent = `Real answers from ${enginesText}, through their official APIs`;
    const pillsEl = card.querySelector(".pills") as HTMLElement;
    pillsEl.setAttribute("aria-label", "Questions to ask AI");
    const slot = card.querySelector(".slot") as HTMLElement;
    const pills: HTMLButtonElement[] = [];
    for (const q of config.questions) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pill";
      b.dataset.testid = "question-pill";
      b.dataset.qid = q.id;
      b.setAttribute("aria-pressed", "false");
      b.title = q.text;
      b.innerHTML = `<span class="q"></span><span class="right"><span class="marks" aria-hidden="true">${marks}</span>${ARROW}</span>`;
      b.querySelector(".q")!.textContent = q.text;
      b.setAttribute("aria-label", `${q.text} — see what ${enginesText} say`);
      pillsEl.appendChild(b);
      pills.push(b);
    }
    shadow.innerHTML = `<style>${CARD_CSS}</style>`;
    shadow.appendChild(card);

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { track("footer_view"); io.disconnect(); } });
      io.observe(host);
    } else track("footer_view");

    const ctx: Ctx = { base, key, config, visitorId, optedOut, track, store: {}, hostDark };
    let panel: { open: (questionId: string) => void; close: () => void } | null = null;
    const setActive = (qid: string | null) => pills.forEach((p) => p.setAttribute("aria-pressed", String(p.dataset.qid === qid)));
    const warm = () => { const l = document.createElement("link"); l.rel = "modulepreload"; l.href = `${base}/widget/ask-ai-panel.js`; document.head.appendChild(l); };
    pillsEl.addEventListener("pointerenter", warm, { once: true });
    pillsEl.addEventListener("focusin", warm, { once: true });

    for (const p of pills) {
      p.addEventListener("click", async () => {
        const qid = p.dataset.qid!;
        if (p.getAttribute("aria-pressed") === "true") { panel?.close(); return; } // click again to collapse
        track("footer_click", { questionId: qid });
        setActive(qid);
        try {
          if (!panel) {
            const mod = await import(/* @vite-ignore */ `${base}/widget/ask-ai-panel.js`);
            panel = mod.createPanel(slot, ctx, { onCollapse: () => setActive(null) });
          }
          panel!.open(qid);
        } catch (e) {
          setActive(null);
          fail("panel", e);
        }
      });
    }
  }

  const start = () => main().catch((e) => fail("main", e));
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
