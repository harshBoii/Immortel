/**
 * Expanded-area CSS (inside the footer card's Shadow DOM). The card grows in place: a grid-rows
 * transition from 0fr → 1fr animates to a fixed small–medium height. Honours prefers-reduced-motion.
 */
export const PANEL_CSS = `
*{box-sizing:border-box}
.ia-expand{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows 320ms cubic-bezier(.2,.8,.2,1),opacity 220ms ease-out}
.ia-expand.open{grid-template-rows:1fr;opacity:1}
.ia-clip{min-height:0;overflow:hidden}
.ia-box{height:var(--ia-h,min(520px,74vh));margin-top:24px;display:flex;flex-direction:column;border:1px solid var(--ia-border);
 border-radius:calc(var(--ia-radius) + 2px);background:var(--ia-bg);overflow:hidden;font-size:14px;line-height:1.5}
.bar{display:flex;align-items:center;gap:8px;padding:8px 10px 8px 14px;border-bottom:1px solid var(--ia-border);flex-wrap:wrap}
.status{font-size:11.5px;color:var(--ia-muted);display:flex;align-items:center;gap:6px;flex:1;min-width:180px}
.dot{width:6px;height:6px;border-radius:50%;background:#16a34a;display:inline-block;flex:none}
.ctas{display:flex;gap:6px;flex-wrap:wrap}
.btn{font:inherit;font-size:13px;border:1px solid var(--ia-border);background:transparent;color:var(--ia-text);border-radius:var(--ia-radius);padding:6px 12px;cursor:pointer;white-space:nowrap;transition:background 120ms,border-color 120ms}
.btn.sm{font-size:12.5px;padding:5px 11px}
.btn:hover{background:var(--ia-hover)}
.btn.primary{background:var(--ia-accent);color:var(--ia-on-accent);border-color:var(--ia-accent)}
.btn.primary:hover{opacity:.92}
.btn.link{border:none;padding:2px 4px;text-decoration:underline;text-underline-offset:2px;color:var(--ia-muted);border-radius:4px}
.btn:disabled{opacity:.45;cursor:default}
.btn:focus-visible,.chip:focus-visible,.tab:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,.x:focus-visible{outline:2px solid var(--ia-accent);outline-offset:2px}
.x{border:none;background:transparent;font-size:15px;line-height:1;color:var(--ia-muted);cursor:pointer;padding:6px 8px;border-radius:999px}
.x:hover{background:var(--ia-hover)}
.body{flex:1;min-height:0;overflow-y:auto;padding:12px 14px;scroll-behavior:smooth}
.tabs{display:flex;gap:4px;border-bottom:1px solid var(--ia-border);margin-bottom:10px}
.tab{font:inherit;font-size:13px;font-weight:600;background:transparent;border:none;border-bottom:2px solid transparent;color:var(--ia-muted);padding:6px 10px 8px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;margin-bottom:-1px}
.tab[aria-selected=true]{color:var(--ia-text);border-bottom-color:var(--ia-accent)}
.tab{font-weight:500;gap:7px;padding:8px 12px 10px;transition:color 120ms}
.tab:hover{color:var(--ia-text)}
.tab[aria-selected=false] .lg{opacity:.7;filter:grayscale(.35)}
.lg{display:inline-flex;line-height:0}
.who-row{display:flex;align-items:center;gap:9px;margin-bottom:6px}
.av{width:28px;height:28px;flex:none;display:grid;place-items:center;border-radius:50%;box-shadow:0 0 0 1px var(--ia-border);background:var(--ia-bg)}
.av-CHATGPT{background:var(--ia-text);color:var(--ia-bg);box-shadow:none}
.av-CLAUDE{background:color-mix(in srgb,#D97757 14%,var(--ia-bg));box-shadow:none}
.av-PERPLEXITY{background:color-mix(in srgb,#1F8A95 14%,var(--ia-bg));box-shadow:none}
.who-name{font-size:14px;font-weight:600;letter-spacing:-.01em}
.who-meta{font-size:11.5px;color:var(--ia-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
/* Each answer is set the way its own app sets it, so it reads like the source it came from. */
.ans.f-CHATGPT{font-family:ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,Arial,sans-serif;font-size:15px;line-height:1.7;letter-spacing:-.003em}
.ans.f-CLAUDE{font-family:ui-serif,"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;font-size:15.5px;line-height:1.65}
.ans.f-GEMINI{font-family:"Google Sans Text","Google Sans",Roboto,ui-sans-serif,system-ui,sans-serif;font-size:15px;line-height:1.75}
.ans.f-PERPLEXITY{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:15px;line-height:1.65;letter-spacing:-.005em}
.ans.f-CLAUDE .md-h,.ans.f-CLAUDE strong{font-weight:600}
.badge{font-size:11px;font-weight:500;border:1px solid var(--ia-border);border-radius:999px;padding:0 6px;color:var(--ia-muted)}
.ans-card{display:flex;flex-direction:column;gap:8px;animation:ia-fade 160ms ease-out both}
.ans-card[hidden]{display:none}
.ans-card>.btn.link{align-self:flex-start;padding-left:0}
.ans{font-size:13.5px;word-wrap:break-word}
.md p{margin:0 0 8px}.md p:last-child{margin-bottom:0}.md ul,.md ol{margin:0 0 8px;padding-left:18px}.md li{margin:3px 0}.md li::marker{color:var(--ia-muted)}
.md-h{font-weight:650}.md strong{font-weight:650}.md a{color:inherit;text-decoration:underline;text-underline-offset:2px;text-decoration-color:var(--ia-border)}
.md code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9em;background:var(--ia-hover);padding:0 4px;border-radius:4px}.md hr{border:none;border-top:1px solid var(--ia-border);margin:8px 0}
.card-foot{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px}
.meta{font-size:11.5px;color:var(--ia-muted);margin:0}
.open{font-size:12px;color:var(--ia-text);text-decoration:none;border-bottom:1px solid var(--ia-border)}
.srcs{display:flex;flex-wrap:wrap;gap:6px}
.src{font-size:11.5px;color:var(--ia-muted);text-decoration:none;border:1px solid var(--ia-border);border-radius:var(--ia-radius);padding:2px 8px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.src:hover{color:var(--ia-text)}
.skel{height:11px;border-radius:6px;background:linear-gradient(90deg,rgba(127,127,127,.08),rgba(127,127,127,.18),rgba(127,127,127,.08));background-size:200% 100%;animation:shimmer 1.2s infinite}
@keyframes shimmer{to{background-position:-200% 0}}
.fu{margin-top:14px;padding-top:12px;border-top:1px dashed var(--ia-border)}
.fu-hd{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;color:var(--ia-muted);margin-bottom:8px}
.chip{font:inherit;font-size:12px;font-weight:500;border:1px solid var(--ia-border);background:transparent;color:var(--ia-text);border-radius:999px;padding:4px 11px 4px 8px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;transition:border-color 120ms,background 120ms}
.fu-hd .chip[aria-pressed=false]{color:var(--ia-muted)}
.fu-hd .chip[aria-pressed=false] .lg{opacity:.6;filter:grayscale(.5)}
.chip[aria-pressed=true],.chip[aria-checked=true]{background:var(--ia-hover);color:var(--ia-text);border-color:var(--ia-text)}
.thread{display:flex;flex-direction:column;gap:8px}
.msg{animation:ia-in 200ms ease-out both;font-size:13.5px}
.msg.v{align-self:flex-end;max-width:85%;background:var(--ia-hover);padding:7px 12px;border-radius:14px 14px 4px 14px}
.msg.e{border:1px solid var(--ia-border);border-radius:12px;padding:12px 14px}
.msg.e .who{font-size:11.5px;font-weight:600;color:var(--ia-muted);margin-bottom:2px}
.msg.b{border-left:3px solid var(--ia-accent);padding:3px 10px}
.msg.b .who{font-size:11px;color:var(--ia-muted)}
.msg.n{font-size:12px;color:var(--ia-muted)}
.msg.r{align-self:flex-start;font-size:12.5px;border:1px dashed var(--ia-border);border-radius:10px;padding:6px 10px;transform-origin:bottom left;animation:ia-receipt 220ms cubic-bezier(.2,.8,.2,1) both}
.offer-actions{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}
.typing{display:inline-flex;gap:3px;padding:4px 0}.typing i{width:5px;height:5px;border-radius:50%;background:var(--ia-muted);animation:blink 1s infinite}.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}
@keyframes blink{50%{opacity:.25}}
/* Dock: the composer morphs into a form card in place */
.dock{border-top:1px solid var(--ia-border);overflow:hidden;transition:height 220ms cubic-bezier(.2,.8,.2,1);will-change:height;flex:none}
.dock-inner{padding:10px 12px;animation:ia-fade 160ms ease-out both}
.composer{display:flex;gap:8px;align-items:center;border:1px solid var(--ia-border);border-radius:999px;padding:4px 4px 4px 14px;background:var(--ia-bg)}
.composer:focus-within{border-color:var(--ia-accent)}
.composer textarea{flex:1;font:inherit;font-size:14px;color:var(--ia-text);background:transparent;border:none;outline:none;resize:none;min-height:24px;max-height:96px;padding:6px 0}
.composer textarea:focus-visible{outline:none}
.send{width:34px;height:34px;padding:0;display:grid;place-items:center;font-size:16px;border-radius:999px}
.form-card{border:1px solid var(--ia-border);border-radius:var(--ia-radius);padding:12px;max-height:min(330px,52vh);overflow-y:auto}
.form-hd{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--ia-muted);margin-bottom:8px}
.form-hd b{color:var(--ia-text);font-size:13px}
.step{animation:ia-slide 180ms cubic-bezier(.2,.8,.2,1) both}
.step.back{animation-name:ia-slide-back}
.field{margin-bottom:10px}
.field label,.field .lbl{display:block;font-size:12.5px;font-weight:600;margin-bottom:5px}
.field .hint{font-weight:400;color:var(--ia-muted);margin-left:6px}
.field input,.field select{width:100%;font:inherit;font-size:14px;color:var(--ia-text);background:transparent;border:1px solid var(--ia-border);border-radius:calc(var(--ia-radius) * .7);padding:7px 10px}
.field .err{color:#dc2626;font-size:12px;margin-top:4px}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.phone{display:flex;gap:6px}.phone select{width:88px;flex:none}
.form-note{font-size:11.5px;color:var(--ia-muted);margin:4px 0 8px}
.form-actions{display:flex;justify-content:flex-end;align-items:center;gap:6px;flex-wrap:wrap}
.form-actions .left{margin-right:auto}
.dots{display:inline-flex;gap:4px}.dots i{width:6px;height:6px;border-radius:50%;background:var(--ia-border)}.dots i.on{background:var(--ia-accent)}
.ft{padding:6px 14px 8px;font-size:11px;color:var(--ia-muted);display:flex;flex-wrap:wrap;gap:2px 8px;align-items:center;border-top:1px solid var(--ia-border);flex:none}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
@keyframes ia-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes ia-fade{from{opacity:0}to{opacity:1}}
@keyframes ia-slide{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
@keyframes ia-slide-back{from{opacity:0;transform:translateX(-24px)}to{opacity:1;transform:none}}
@keyframes ia-receipt{from{opacity:0;transform:scale(.96) translateY(8px)}to{opacity:1;transform:none}}
@media (max-width:640px){
 .ia-box{height:var(--ia-h-m,min(600px,74vh))}
 .status{min-width:100%}
}
@media (prefers-reduced-motion:reduce){
 .ia-expand,.dock{transition-duration:1ms}
 .msg,.dock-inner,.step,.msg.r,.ans-card{animation:ia-fade 100ms ease-out both}
 .skel,.typing i{animation:none}
}`;
