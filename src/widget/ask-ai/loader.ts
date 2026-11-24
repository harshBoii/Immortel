/**
 * Ask AI footer loader (IIFE, no dependencies). Budget: ≤ 15 KB gzipped (checked in CI).
 *
 *   <script src="https://app.immortel.ai/widget/ask-ai.js" data-site-key="pk_…" async></script>
 *
 * - Reserves its height before data arrives (no layout shift), renders inside a Shadow DOM.
 * - Finds data-anchor, else <footer>/[role=contentinfo], else the end of <body>.
 * - Fails silently: any error is reported to the events endpoint and the host page is untouched.
 * - Loads the panel (Preact) only when a visitor picks a question.
 */
import type { Ctx, Theme, WidgetConfig } from "./types";

(function () {
  const script = (document.currentScript as HTMLScriptElement | null) ?? document.querySelector<HTMLScriptElement>("script[data-site-key]");
  if (!script || (window as unknown as { __immortelAskAi?: boolean }).__immortelAskAi) return;
  (window as unknown as { __immortelAskAi?: boolean }).__immortelAskAi = true;
  const key = script.dataset.siteKey || "";
  const base = new URL(script.src, location.href).origin;
  const ROW_H = 76;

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
    // No `contain`/transform here: the panel lives in its own body-level host (see openPanelHost).
    host.style.cssText = `display:block;min-height:${ROW_H}px;width:100%;`;
    const anchorSel = script!.dataset.anchor;
    const anchor = anchorSel ? document.querySelector(anchorSel) : null;
    if (anchor) { anchor.appendChild(host); return { host, found: `anchor ${anchorSel}` }; }
    const footer = document.querySelector("footer, [role=contentinfo]");
    if (footer) { footer.appendChild(host); return { host, found: footer.tagName.toLowerCase() === "footer" ? "<footer>" : "[role=contentinfo]" }; }
    document.body.appendChild(host);
    return { host, found: "end of <body>" };
  }

  // ── Theme detection (setup mode) ─────────────────────────────────────────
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

  // ── Footer row (vanilla DOM inside Shadow DOM) ───────────────────────────
  const ROW_CSS = `
:host{all:initial;display:block}
.row{box-sizing:border-box;font-family:var(--ia-font);color:var(--ia-text);border:1px solid var(--ia-border);border-radius:var(--ia-radius);
 padding:12px 16px;margin:12px auto;max-width:960px;display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;background:var(--ia-bg)}
.title{font-weight:600;font-size:15px;white-space:nowrap}
.engines{display:flex;gap:6px;flex-wrap:wrap;font-size:13px;color:var(--ia-muted)}
.engines span{border:1px solid var(--ia-border);border-radius:999px;padding:2px 9px}
.pick{margin-left:auto;position:relative}
select{font:inherit;font-size:14px;color:var(--ia-text);background:var(--ia-bg);border:1px solid var(--ia-border);border-radius:calc(var(--ia-radius) * .7);padding:7px 30px 7px 10px;max-width:min(80vw,380px);cursor:pointer}
select:focus-visible{outline:2px solid var(--ia-accent);outline-offset:2px}
.note{flex-basis:100%;font-size:12px;color:var(--ia-muted)}
.skeleton{height:${ROW_H - 24}px;margin:12px auto;max-width:960px;border-radius:12px;background:linear-gradient(90deg,rgba(127,127,127,.08),rgba(127,127,127,.14),rgba(127,127,127,.08))}
@media (max-width:640px){.pick{margin-left:0;width:100%}select{width:100%;max-width:none}}`;

  function themeVars(t: Theme, dark: boolean): string {
    const auto = t.scheme === "auto" || !t.scheme;
    const d = auto && dark;
    return `--ia-font:${t.fontFamily && t.fontFamily !== "inherit" ? t.fontFamily : "inherit"};--ia-text:${d ? "#f2f2f0" : t.text};--ia-bg:${d ? "#18181b" : t.background};--ia-muted:${d ? "#a1a1aa" : t.muted};--ia-accent:${d ? "#f2f2f0" : t.accent};--ia-border:${d ? "rgba(255,255,255,.16)" : t.border};--ia-radius:${t.radius}px;`;
  }

  async function main() {
    const { host, found } = place();
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `<style>${ROW_CSS}</style><div class="skeleton" aria-hidden="true"></div>`;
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

    const row = document.createElement("div");
    row.className = "row";
    row.setAttribute("role", "region");
    row.setAttribute("aria-label", `Ask AI about ${config.brandName}`);
    const title = document.createElement("span");
    title.className = "title";
    title.textContent = `Ask AI about ${config.brandName}`;
    const engines = document.createElement("span");
    engines.className = "engines";
    for (const e of config.engines) { const s = document.createElement("span"); s.textContent = e.label; engines.appendChild(s); }
    const pick = document.createElement("label");
    pick.className = "pick";
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Pick a question to ask AI");
    select.innerHTML = `<option value="">Pick a question…</option>`;
    for (const q of config.questions) { const o = document.createElement("option"); o.value = q.id; o.textContent = q.text; select.appendChild(o); }
    pick.appendChild(select);
    const note = document.createElement("span");
    note.className = "note";
    note.textContent = "Answers come from each engine's official API, generated on click.";
    row.append(title, engines, pick, note);
    shadow.innerHTML = `<style>${ROW_CSS}</style>`;
    shadow.appendChild(row);

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { track("footer_view"); io.disconnect(); } });
      io.observe(host);
    } else track("footer_view");

    const ctx: Ctx = { base, key, config, visitorId, optedOut, track, store: {}, hostDark };
    let panel: { open: (questionId: string) => void } | null = null;
    // The panel gets its own host at <body> level so a customer's footer styles (transform, filter,
    // contain, overflow) can never trap the fixed-position panel or clip it.
    const openPanelHost = () => {
      const panelHost = document.createElement("div");
      panelHost.setAttribute("data-immortel-ask-ai-panel", "");
      panelHost.style.cssText = `position:relative;z-index:2147483000;${themeVars(config.theme, hostDark())}`;
      document.body.appendChild(panelHost);
      return { panelHost, panelShadow: panelHost.attachShadow({ mode: "open" }) };
    };
    select.addEventListener("change", async () => {
      const qid = select.value;
      if (!qid) return;
      track("footer_click", { questionId: qid });
      try {
        if (!panel) {
          const mod = await import(/* @vite-ignore */ `${base}/widget/ask-ai-panel.js`);
          const { panelHost, panelShadow } = openPanelHost();
          panel = mod.createPanel(panelShadow, ctx, panelHost);
        }
        panel!.open(qid);
      } catch (e) {
        fail("panel", e);
      }
      select.value = "";
    });
    // Pre-warm the panel bundle when the row is near the viewport.
    const warm = () => { const l = document.createElement("link"); l.rel = "modulepreload"; l.href = `${base}/widget/ask-ai-panel.js`; document.head.appendChild(l); };
    select.addEventListener("focus", warm, { once: true });
    select.addEventListener("pointerenter", warm, { once: true });
  }

  const start = () => main().catch((e) => fail("main", e));
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
