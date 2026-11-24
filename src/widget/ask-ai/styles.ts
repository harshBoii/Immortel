/** Panel CSS (inside the Shadow DOM). Transitions honour prefers-reduced-motion. */
export const PANEL_CSS = `
*{box-sizing:border-box}
.ia-panel{position:fixed;z-index:2147483000;right:16px;bottom:16px;width:min(760px,calc(100vw - 32px));max-height:min(88vh,880px);
 display:flex;flex-direction:column;font-family:var(--ia-font,system-ui,-apple-system,Segoe UI,Roboto,sans-serif);font-size:14px;line-height:1.45;
 color:var(--ia-text);background:var(--ia-bg);border:1px solid var(--ia-border);border-radius:calc(var(--ia-radius) + 4px);
 box-shadow:0 24px 64px rgba(0,0,0,.22);overflow:hidden;opacity:0;transform:translateY(12px) scale(.985);pointer-events:none;
 transition:opacity 180ms ease-out,transform 220ms cubic-bezier(.2,.8,.2,1)}
.ia-panel.open{opacity:1;transform:none;pointer-events:auto}
.hd{display:flex;align-items:flex-start;gap:10px;padding:14px 16px 10px;border-bottom:1px solid var(--ia-border)}
.hd h2{margin:0;font-size:16px;font-weight:650;flex:1;min-width:0}
.ctas{display:flex;gap:6px;flex-wrap:wrap}
.btn{font:inherit;font-size:13px;border:1px solid var(--ia-border);background:transparent;color:var(--ia-text);border-radius:calc(var(--ia-radius) * .8);padding:6px 11px;cursor:pointer;white-space:nowrap}
.btn:hover{background:rgba(127,127,127,.08)}
.btn.primary{background:var(--ia-accent);color:var(--ia-bg);border-color:var(--ia-accent)}
.btn.link{border:none;padding:2px 4px;text-decoration:underline;text-underline-offset:2px;color:var(--ia-muted)}
.btn:disabled{opacity:.5;cursor:default}
.btn:focus-visible,.chip:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--ia-accent);outline-offset:2px}
.x{border:none;background:transparent;font-size:18px;line-height:1;color:var(--ia-muted);cursor:pointer;padding:4px 6px;border-radius:6px}
.body{flex:1;min-height:0;overflow-y:auto;padding:12px 16px;scroll-behavior:smooth}
.status{font-size:12px;color:var(--ia-muted);display:flex;align-items:center;gap:6px;margin-bottom:10px}
.dot{width:7px;height:7px;border-radius:50%;background:#16a34a;display:inline-block}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}
.card{border:1px solid var(--ia-border);border-radius:var(--ia-radius);padding:10px 12px;display:flex;flex-direction:column;gap:6px;min-width:0}
.card h3{margin:0;font-size:13px;font-weight:650}
.card .api{font-weight:400;color:var(--ia-muted)}
.ans{white-space:pre-wrap;font-size:13px;word-wrap:break-word}
.meta{font-size:11.5px;color:var(--ia-muted)}
.srcs{margin:0;padding-left:16px;font-size:12px}
.srcs a{color:inherit}
.skel{height:12px;border-radius:6px;background:linear-gradient(90deg,rgba(127,127,127,.08),rgba(127,127,127,.18),rgba(127,127,127,.08));background-size:200% 100%;animation:shimmer 1.2s infinite}
@keyframes shimmer{to{background-position:-200% 0}}
.fu{margin-top:14px;padding-top:12px;border-top:1px solid var(--ia-border)}
.fu-hd{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;color:var(--ia-muted);margin-bottom:8px}
.chip{font:inherit;font-size:12.5px;border:1px solid var(--ia-border);background:transparent;color:var(--ia-text);border-radius:999px;padding:4px 11px;cursor:pointer}
.chip[aria-pressed=true],.chip[aria-checked=true]{background:var(--ia-accent);color:var(--ia-bg);border-color:var(--ia-accent)}
.thread{display:flex;flex-direction:column;gap:8px}
.msg{animation:ia-in 200ms ease-out both}
.msg.v{align-self:flex-end;max-width:85%;background:rgba(127,127,127,.12);padding:7px 11px;border-radius:12px 12px 4px 12px}
.msg.e{border:1px solid var(--ia-border);border-radius:10px;padding:8px 11px}
.msg.e .who{font-size:12px;font-weight:600;margin-bottom:2px}
.msg.b{border-left:3px solid var(--ia-accent);padding:4px 10px;font-size:13px}
.msg.b .who{font-size:11.5px;color:var(--ia-muted)}
.msg.n{font-size:12px;color:var(--ia-muted)}
.msg.r{align-self:flex-start;font-size:12.5px;border:1px dashed var(--ia-border);border-radius:10px;padding:6px 10px;transform-origin:bottom left;animation:ia-receipt 220ms cubic-bezier(.2,.8,.2,1) both}
.offer-actions{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}
.typing{display:inline-flex;gap:3px}.typing i{width:5px;height:5px;border-radius:50%;background:var(--ia-muted);animation:blink 1s infinite}.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}
@keyframes blink{50%{opacity:.25}}
/* ── Dock: the composer morphs into a form card in place ── */
.dock{border-top:1px solid var(--ia-border);overflow:hidden;transition:height 220ms cubic-bezier(.2,.8,.2,1);will-change:height}
.dock-inner{padding:10px 16px;animation:ia-fade 160ms ease-out both}
.composer{display:flex;gap:8px;align-items:flex-end}
.composer textarea{flex:1;font:inherit;font-size:14px;color:var(--ia-text);background:transparent;border:1px solid var(--ia-border);border-radius:calc(var(--ia-radius) * .8);padding:8px 10px;resize:none;min-height:40px;max-height:120px}
.form-card{border:1px solid var(--ia-border);border-radius:var(--ia-radius);padding:12px}
.form-hd{display:flex;justify-content:space-between;align-items:center;font-size:12.5px;color:var(--ia-muted);margin-bottom:8px}
.form-hd b{color:var(--ia-text);font-size:13.5px}
.step{animation:ia-slide 180ms cubic-bezier(.2,.8,.2,1) both}
.step.back{animation-name:ia-slide-back}
.field{margin-bottom:10px}
.field label,.field .lbl{display:block;font-size:12.5px;font-weight:600;margin-bottom:5px}
.field .hint{font-weight:400;color:var(--ia-muted);margin-left:6px}
.field input,.field select{width:100%;font:inherit;font-size:14px;color:var(--ia-text);background:transparent;border:1px solid var(--ia-border);border-radius:calc(var(--ia-radius) * .7);padding:8px 10px}
.field .err{color:#dc2626;font-size:12px;margin-top:4px}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.phone{display:flex;gap:6px}.phone select{width:92px;flex:none}
.form-note{font-size:11.5px;color:var(--ia-muted);margin:4px 0 8px}
.form-actions{display:flex;justify-content:flex-end;align-items:center;gap:6px;flex-wrap:wrap}
.form-actions .left{margin-right:auto}
.dots{display:inline-flex;gap:4px}.dots i{width:6px;height:6px;border-radius:50%;background:var(--ia-border)}.dots i.on{background:var(--ia-accent)}
.ft{padding:8px 16px 10px;font-size:11.5px;color:var(--ia-muted);display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;border-top:1px solid var(--ia-border)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
@keyframes ia-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes ia-fade{from{opacity:0}to{opacity:1}}
@keyframes ia-slide{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
@keyframes ia-slide-back{from{opacity:0;transform:translateX(-24px)}to{opacity:1;transform:none}}
@keyframes ia-receipt{from{opacity:0;transform:scale(.96) translateY(8px)}to{opacity:1;transform:none}}
@media (max-width:640px){
 .ia-panel{right:0;left:0;bottom:0;top:auto;width:100%;max-height:var(--ia-vvh,100dvh);height:var(--ia-vvh,100dvh);border-radius:16px 16px 0 0}
 .cards{grid-template-columns:1fr}
}
@media (prefers-reduced-motion:reduce){
 .ia-panel,.dock{transition-duration:1ms}
 .msg,.dock-inner,.step,.msg.r{animation:ia-fade 100ms ease-out both}
 .skel,.typing i{animation:none}
}`;
