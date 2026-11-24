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

(function () {
  const script = (document.currentScript as HTMLScriptElement | null) ?? document.querySelector<HTMLScriptElement>("script[data-site-key]");
  if (!script || (window as unknown as { __immortelAskAi?: boolean }).__immortelAskAi) return;
  (window as unknown as { __immortelAskAi?: boolean }).__immortelAskAi = true;
  const key = script.dataset.siteKey || "";
  const base = new URL(script.src, location.href).origin;
  const ROW_H = 150; // compact card height incl. margins — reserved before data arrives
  const SYSTEM_FONT = `ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif`;

  const ls = {
    get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
  };
  const optedOut = ls.get("immortel_optout") === "1";
  let visitorId = optedOut ? "" : ls.get("immortel_vid") || "";
  if (!visitorId) {
    visitorId = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, "").slice(0, 32);
    if (!optedOut) ls.set("immortel_vid", visitorId);
  }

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
    host.setAttribute("data-immortel-ask-ai", "");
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
  function themeVars(t: Theme, dark: boolean): string {
    const d = (t.scheme === "auto" || !t.scheme) && dark;
    const font = t.fontFamily && t.fontFamily !== "inherit" ? t.fontFamily : SYSTEM_FONT;
    const bg = d ? "#18181b" : t.background;
    return `--ia-font:${font};--ia-text:${d ? "#f2f2f0" : t.text};--ia-bg:${bg};--ia-muted:${d ? "#a1a1aa" : t.muted};` +
      `--ia-accent:${d ? "#f2f2f0" : t.accent};--ia-on-accent:${d ? "#18181b" : t.background};--ia-border:${d ? "rgba(255,255,255,.14)" : t.border};` +
      `--ia-hover:${d ? "rgba(255,255,255,.07)" : "rgba(20,20,19,.05)"};--ia-radius:${t.radius}px;`;
  }

  // ── Compact card ─────────────────────────────────────────────────────────
  const CARD_CSS = `
:host{all:initial;display:block}
.card{box-sizing:border-box;font-family:var(--ia-font);color:var(--ia-text);background:var(--ia-bg);border:1px solid var(--ia-border);
 border-radius:calc(var(--ia-radius) + 8px);padding:14px 16px;margin:12px auto;max-width:960px;box-shadow:0 1px 2px rgba(0,0,0,.04),0 4px 16px rgba(0,0,0,.03)}
.top{display:flex;align-items:center;gap:10px;min-width:0}
.spark{width:30px;height:30px;flex:none;border-radius:9px;background:var(--ia-accent);color:var(--ia-on-accent);display:grid;place-items:center}
.ttl{min-width:0}
.title{display:block;font-weight:650;font-size:15px;line-height:1.25}
.sub{display:block;font-size:12px;color:var(--ia-muted);line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pills{display:flex;gap:8px;overflow-x:auto;margin-top:12px;padding:2px 1px 4px;scrollbar-width:none;-webkit-mask-image:linear-gradient(90deg,#000 90%,transparent);mask-image:linear-gradient(90deg,#000 90%,transparent)}
.pills::-webkit-scrollbar{display:none}
.pill{flex:none;font:inherit;font-size:13px;line-height:1.2;color:var(--ia-text);background:transparent;border:1px solid var(--ia-border);border-radius:999px;
 padding:8px 13px;cursor:pointer;display:inline-flex;align-items:center;gap:7px;max-width:340px;transition:background 120ms,border-color 120ms,color 120ms}
.pill span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pill svg{flex:none;opacity:.6}
.pill:hover{border-color:var(--ia-accent);background:var(--ia-hover)}
.pill[aria-pressed=true]{background:var(--ia-accent);color:var(--ia-on-accent);border-color:var(--ia-accent)}
.pill[aria-pressed=true] svg{opacity:1}
.pill:focus-visible{outline:2px solid var(--ia-accent);outline-offset:2px}
.skeleton{height:${ROW_H - 24}px;margin:12px auto;max-width:960px;border-radius:16px;background:linear-gradient(90deg,rgba(127,127,127,.06),rgba(127,127,127,.12),rgba(127,127,127,.06))}
@media (max-width:640px){.card{margin:10px 8px;padding:12px}.pill{max-width:78vw}}
@media (prefers-reduced-motion:reduce){.pill{transition:none}}`;
  const SPARK = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2zm7 11l.95 2.55L22.5 16.5l-2.55.95L19 20l-.95-2.55L15.5 16.5l2.55-.95L19 13z"/></svg>`;
  const ARROW = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;

  async function main() {
    const { host, found } = place();
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `<style>${CARD_CSS}</style><div class="skeleton" aria-hidden="true"></div>`;
    const setupToken = new URLSearchParams(location.search).get("immortel_setup");
    if (setupToken) {
      fetch(`${base}/api/public/ask-ai/setup`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, token: setupToken, theme: detectTheme(), placement: { found, anchor: script!.dataset.anchor || null }, pageUrl: location.href }),
      }).then((r) => {
        const b = document.createElement("div");
        b.style.cssText = "position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#141413;color:#fff;font:13px system-ui;padding:8px 14px;border-radius:8px";
        b.textContent = r.ok ? `Immortel setup: theme + placement (${found}) sent ✓ — return to the dashboard` : "Immortel setup: invalid setup link";
        document.body.appendChild(b);
      }).catch((e) => fail("setup", e));
    }
    const res = await fetch(`${base}/api/public/ask-ai/config?key=${encodeURIComponent(key)}`);
    if (!res.ok) { host.remove(); return; }
    const config = (await res.json()) as WidgetConfig;
    if (!config.questions.length || (config.status !== "LIVE" && !setupToken && !/preview\.html$/.test(location.pathname))) { host.remove(); return; }
    host.style.cssText += themeVars(config.theme, hostDark());

    const card = document.createElement("section");
    card.className = "card";
    card.setAttribute("aria-label", `Ask AI about ${config.brandName}`);
    const engineNames = config.engines.map((e) => e.label);
    const enginesText = engineNames.length > 1 ? `${engineNames.slice(0, -1).join(", ")} and ${engineNames[engineNames.length - 1]}` : engineNames[0] ?? "AI engines";
    card.innerHTML =
      `<div class="top"><span class="spark">${SPARK}</span><span class="ttl"><span class="title"></span>` +
      `<span class="sub"></span></span></div><div class="pills" role="group"></div><div class="slot"></div>`;
    card.querySelector(".title")!.textContent = `Ask AI about ${config.brandName}`;
    card.querySelector(".sub")!.textContent = `Real answers from ${enginesText}, via their official APIs, generated on click.`;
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
      b.innerHTML = `<span></span>${ARROW}`;
      b.querySelector("span")!.textContent = q.text;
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
