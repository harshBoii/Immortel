"use client";

// Interactive demo of the Ask AI footer widget (the UI in public/widget/ask-ai.js +
// ask-ai-panel.js), set on a fictional store, Ferncroft. Answers here are pre-written
// samples; on a customer's site they come live from each engine's official API.

import { ArrowUpRight, Flower2, Leaf, ShoppingBag, Sprout } from "lucide-react";
import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import { SiClaude, SiOpenai } from "react-icons/si";

type Engine = "CHATGPT" | "CLAUDE";
type Block = { p: string } | { ul: string[] };
type Answer = { blocks: Block[]; sources: string[] };
type DemoQuestion = { id: string; text: string; answers: Record<Engine, Answer> };
type Msg = { id: number; kind: "v" | "e" | "n"; text: string; engine?: Engine };

const BRAND = "Ferncroft";
const DOMAIN = "ferncroft.example";
const ENGINES: { engine: Engine; label: string }[] = [
  { engine: "CHATGPT", label: "ChatGPT" },
  { engine: "CLAUDE", label: "Claude" },
];
const FOLLOW_UP_LIMIT = 3;

const QUESTIONS: DemoQuestion[] = [
  {
    id: "guarantee",
    text: "Do Ferncroft plants come with a guarantee?",
    answers: {
      CHATGPT: {
        blocks: [
          { p: "Yes. Ferncroft offers a **30-day happy plant guarantee**:" },
          { ul: ["If a plant arrives damaged or declines within 30 days, they replace it for free.", "You send a photo through your order page; no need to return the plant.", "Replacements usually ship within 2 business days."] },
        ],
        sources: [`${DOMAIN}/guarantee`, `${DOMAIN}/help/replacements`],
      },
      CLAUDE: {
        blocks: [
          { p: "They do. Every Ferncroft plant is covered for 30 days after delivery. If it arrives damaged or starts to struggle in that window, you share a photo from your order page and they send a replacement at no cost." },
          { p: "The guarantee doesn’t cover plants that have been repotted into non-draining containers, so it’s worth keeping the nursery pot for the first few weeks." },
        ],
        sources: [`${DOMAIN}/guarantee`],
      },
    },
  },
  {
    id: "subscription",
    text: "How does the Ferncroft plant subscription work?",
    answers: {
      CHATGPT: {
        blocks: [
          { p: "The **Ferncroft Club** sends one new plant a month:" },
          { ul: ["$29/month, including a pot and a care card.", "Choose easy-care, pet-safe or statement plants.", "Skip or cancel any month from your account."] },
        ],
        sources: [`${DOMAIN}/club`, `${DOMAIN}/help/subscriptions`],
      },
      CLAUDE: {
        blocks: [
          { p: "Ferncroft Club is a monthly subscription at $29. Each box has one plant chosen for your light conditions, a ceramic pot and a care card. You pick a track (easy-care, pet-safe or statement) and can skip or cancel from your account before the 20th of the month." },
        ],
        sources: [`${DOMAIN}/club`],
      },
    },
  },
  {
    id: "pets",
    text: "Which Ferncroft plants are safe for cats?",
    answers: {
      CHATGPT: {
        blocks: [
          { p: "Ferncroft tags pet-friendly plants with a **paw icon**. Popular cat-safe picks include:" },
          { ul: ["Calathea", "Boston fern", "Parlor palm", "Peperomia"] },
          { p: "Avoid pothos and snake plants if your cat likes to chew leaves." },
        ],
        sources: [`${DOMAIN}/collections/pet-safe`],
      },
      CLAUDE: {
        blocks: [
          { p: "Their pet-safe collection lists calatheas, Boston ferns, parlor palms and peperomias as non-toxic to cats. Each product page carries a paw icon when it’s pet-friendly, and the Club has a pet-safe track if you’d rather not check every month." },
        ],
        sources: [`${DOMAIN}/collections/pet-safe`, `${DOMAIN}/club`],
      },
    },
  },
  {
    id: "winter",
    text: "Does Ferncroft ship plants in winter?",
    answers: {
      CHATGPT: {
        blocks: [
          { p: "Yes, year-round. In cold months Ferncroft adds **heat packs and insulated wrap**, and may hold an order for a day or two if the forecast at your address drops below freezing." },
        ],
        sources: [`${DOMAIN}/shipping`],
      },
      CLAUDE: {
        blocks: [
          { p: "They ship all year. From November to March, orders go out with insulation and a heat pack, and Ferncroft pauses shipments to areas with a hard-freeze forecast, emailing you the new date." },
        ],
        sources: [`${DOMAIN}/shipping`],
      },
    },
  },
];

/** Canned follow-up replies, matched on keywords. */
const FOLLOW_UPS: { keys: RegExp; reply: Record<Engine, string> }[] = [
  { keys: /price|cost|cheap|expensive|\$|how much/i, reply: { CHATGPT: "Single plants start at $18, and the Ferncroft Club is $29/month including a pot.", CLAUDE: "Plants range from about $18 for small pots to $95 for statement plants; the Club is $29 a month." } },
  { keys: /ship|deliver|arriv|post|when/i, reply: { CHATGPT: "Orders ship Monday–Wednesday so plants never sit in a depot over a weekend. Most arrive in 2–4 days.", CLAUDE: "They dispatch early in the week to avoid weekend depots; delivery usually takes two to four days." } },
  { keys: /cat|dog|pet|toxic|safe/i, reply: { CHATGPT: "Look for the paw icon on product pages. Calatheas, Boston ferns and parlor palms are all pet-safe.", CLAUDE: "The pet-safe collection is the quickest route; every plant there is non-toxic to cats and dogs." } },
  { keys: /water|light|care|sun|dark|repot|die|dying/i, reply: { CHATGPT: "Every order includes a care card, and each product page lists light and watering needs. For low light, try a ZZ plant or parlor palm.", CLAUDE: "Each plant ships with a care card. For darker rooms, Ferncroft recommends ZZ plants and parlor palms." } },
  { keys: /cancel|skip|pause|club|subscri/i, reply: { CHATGPT: "You can skip, pause or cancel the Club from your account before the 20th of the month.", CLAUDE: "Skips and cancellations are self-serve in your account, as long as you change it before the 20th." } },
  { keys: /return|refund|guarantee|replace|damag/i, reply: { CHATGPT: "The 30-day happy plant guarantee covers damage and decline; send a photo and they replace it.", CLAUDE: "Within 30 days of delivery, a photo is enough for a free replacement." } },
];
const FALLBACK: Record<Engine, string> = {
  CHATGPT: `I couldn’t find that on ${DOMAIN}. The team can help directly: use “Talk to the team” above.`,
  CLAUDE: `${BRAND}’s site doesn’t cover that. “Talk to the team” above is the best way to ask them.`,
};

function EngineMark({ engine, size = 14 }: { engine: Engine; size?: number }) {
  const Icon = engine === "CHATGPT" ? SiOpenai : SiClaude;
  return <Icon className="ia-logo" style={{ width: size, height: size, color: engine === "CLAUDE" ? "#D97757" : "currentColor" }} aria-hidden="true" />;
}

/** **bold** only, like the panel's markdown subset. */
function Inline({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*]+\*\*)/).map((part, i) => part.startsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part)}</>;
}

function AnswerCard({ engine, answer }: { engine: Engine; answer: Answer }) {
  const label = ENGINES.find((e) => e.engine === engine)!.label;
  return (
    <div className="ans-card">
      <div className="who-row">
        <span className={`av av-${engine}`}><EngineMark engine={engine} size={15} /></span>
        <span><span className="who-name">{label}</span> <span className="badge">Official API</span></span>
      </div>
      <div className={`ans md f-${engine}`}>
        {answer.blocks.map((b, i) => "p" in b ? <p key={i}><Inline text={b.p} /></p> : <ul key={i}>{b.ul.map((li) => <li key={li}><Inline text={li} /></li>)}</ul>)}
      </div>
      <div className="srcs">{answer.sources.map((s) => <span key={s} className="src">{s}</span>)}</div>
      <div className="card-foot"><p className="meta">Sample answer for this demo</p><span className="open">Continue in {label} ↗</span></div>
    </div>
  );
}

/** The app's theme CSS forces a dark !important background on every input; an inline !important outranks it. */
function clearAppInputTheme(el: HTMLInputElement | null) {
  if (!el) return;
  for (const [prop, value] of [["background-color", "transparent"], ["border", "0"], ["box-shadow", "none"], ["border-radius", "0"], ["color", "var(--ia-text)"]]) {
    el.style.setProperty(prop, value, "important");
  }
}

export default function WidgetDemo() {
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const msgId = useRef(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [loadingAnswer, setLoadingAnswer] = useState(false);
  const [tab, setTab] = useState<Engine>("CHATGPT");
  const [askEngines, setAskEngines] = useState<Engine[]>(["CHATGPT", "CLAUDE"]);
  const [thread, setThread] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [followUps, setFollowUps] = useState(0);

  const question = QUESTIONS.find((q) => q.id === openId) ?? null;

  function open(id: string, byUser = true) {
    if (byUser) touched.current = true;
    if (openId === id) { setOpenId(null); return; }
    setOpenId(id);
    setTab("CHATGPT");
    setThread([]);
    setFollowUps(0);
    setLoadingAnswer(true);
    window.setTimeout(() => setLoadingAnswer(false), 750);
  }

  // No auto-open: opening adds ~500px of height, which felt like a jump mid-scroll.
  // The panel grows with its content (no inner scroll box), so the wheel always scrolls the page.

  function push(kind: Msg["kind"], text: string, engine?: Engine) {
    setThread((t) => [...t, { id: ++msgId.current, kind, text, engine }]);
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    touched.current = true;
    const text = draft.trim();
    if (!text || typing || followUps >= FOLLOW_UP_LIMIT || !askEngines.length) return;
    setDraft("");
    push("v", text);
    setFollowUps((n) => n + 1);
    setTyping(true);
    const match = FOLLOW_UPS.find((f) => f.keys.test(text));
    askEngines.forEach((engine, i) => {
      window.setTimeout(() => {
        push("e", match ? match.reply[engine] : FALLBACK[engine], engine);
        if (i === askEngines.length - 1) {
          setTyping(false);
          if (followUps + 1 >= FOLLOW_UP_LIMIT) push("n", "You’ve reached the follow-up limit for this chat.");
        }
      }, 900 + i * 700);
    });
  }

  const themeVars = {
    "--ia-font": "var(--fl-serif)",
    "--ia-text": "#22301f",
    "--ia-bg": "#f6f1e7",
    "--ia-muted": "color-mix(in srgb, #22301f 62%, transparent)",
    "--ia-accent": "#2f5d3a",
    "--ia-on-accent": "#f6f1e7",
    "--ia-border": "color-mix(in srgb, #22301f 16%, transparent)",
    "--ia-hover": "color-mix(in srgb, #22301f 5%, transparent)",
    "--ia-radius": "8px",
  } as CSSProperties;

  return (
    <div className="fern-site" ref={rootRef}>
      <div className="fern-nav">
        <strong><Sprout aria-hidden="true" /> Ferncroft</strong>
        <span className="fern-links"><span>Shop</span><span>Plant care</span><span>Club</span></span>
        <ShoppingBag aria-hidden="true" className="fern-bag" />
      </div>

      <div className="fern-hero">
        <div>
          <span className="fern-kicker">SPRING COLLECTION</span>
          <p className="fern-title">Plants that<br />arrive happy.</p>
          <span className="fern-shop">Shop plants <ArrowUpRight aria-hidden="true" /></span>
        </div>
        <div className="fern-products">
          {[{ n: "Calathea", p: "$42", I: Leaf }, { n: "Boston fern", p: "$34", I: Sprout }, { n: "Peace lily", p: "$38", I: Flower2 }].map(({ n, p, I }) => (
            <div key={n} className="fern-product"><span className="fern-pot"><I aria-hidden="true" /></span><span>{n}</span><small>{p}</small></div>
          ))}
        </div>
      </div>

      {/* The widget, as it renders in the store's footer */}
      <div className="fern-footer">
        <section className="ia-widget" style={themeVars} aria-label={`Ask AI about ${BRAND} (interactive demo)`}>
          <div className="top">
            <div className="head"><h2 className="title">Ask AI about {BRAND}</h2><p className="sub">Real answers from ChatGPT and Claude, through their official APIs</p></div>
            <ul className="engines" aria-label="AI engines">{ENGINES.map((e) => <li key={e.engine} className="eng"><EngineMark engine={e.engine} size={15} /><span>{e.label}</span></li>)}</ul>
          </div>
          <div className="pills" role="group" aria-label="Questions to ask AI">
            {QUESTIONS.map((q) => (
              <button key={q.id} type="button" className="pill" aria-pressed={openId === q.id} onClick={() => open(q.id)}>
                <span className="q">{q.text}</span>
                <span className="right"><span className="marks" aria-hidden="true">{ENGINES.map((e) => <span key={e.engine} className="mark"><EngineMark engine={e.engine} size={12} /></span>)}</span>
                  <svg className="arr" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="square" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9" /></svg></span>
              </button>
            ))}
          </div>

          <div className={`ia-expand${question ? " open" : ""}`}>
            <div className="ia-clip">
              {question && (
                <div className="ia-box">
                  <div className="bar">
                    <span className="status" aria-live="polite">{loadingAnswer ? "Asking ChatGPT and Claude…" : "Answers loaded from ChatGPT, Claude"}</span>
                    <span className="ctas"><button type="button" className="btn sm" onClick={() => push("n", `In the live widget this opens a short form that goes straight to ${BRAND}’s team.`)}>Talk to the team</button></span>
                    <button type="button" className="x" aria-label="Collapse" onClick={() => setOpenId(null)}>✕</button>
                  </div>
                  <div className="body" ref={bodyRef}>
                    <div className="tabs" role="tablist">
                      {ENGINES.map((e) => <button key={e.engine} type="button" role="tab" className="tab" aria-selected={tab === e.engine} onClick={() => { touched.current = true; setTab(e.engine); }}><span className="lg"><EngineMark engine={e.engine} size={14} /></span>{e.label}</button>)}
                    </div>
                    {loadingAnswer
                      ? <div className="skel-stack"><div className="skel" style={{ width: "92%" }} /><div className="skel" style={{ width: "80%" }} /><div className="skel" style={{ width: "64%" }} /></div>
                      : <AnswerCard key={`${question.id}-${tab}`} engine={tab} answer={question.answers[tab]} />}
                    <div className="fu">
                      <div className="fu-hd">Follow up · ask
                        {ENGINES.map((e) => {
                          const on = askEngines.includes(e.engine);
                          return <button key={e.engine} type="button" className="chip" aria-pressed={on} onClick={() => setAskEngines((cur) => on ? cur.filter((x) => x !== e.engine) : [...cur, e.engine])}><span className="lg"><EngineMark engine={e.engine} size={12} /></span>{e.label}</button>;
                        })}
                      </div>
                      <div className="thread">
                        {thread.map((m) => m.kind === "v"
                          ? <div key={m.id} className="msg v">{m.text}</div>
                          : m.kind === "e"
                            ? <div key={m.id} className="msg e"><div className="who">{ENGINES.find((e) => e.engine === m.engine)?.label}</div><div className={`ans f-${m.engine}`}>{m.text}</div></div>
                            : <div key={m.id} className="msg n">{m.text}</div>)}
                        {typing && <span className="typing" aria-label="Waiting for answers"><i /><i /><i /></span>}
                      </div>
                    </div>
                  </div>
                  <div className="dock"><div className="dock-inner">
                    <form className="composer" onSubmit={send}>
                      <input ref={clearAppInputTheme} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={followUps >= FOLLOW_UP_LIMIT ? "Follow-up limit reached" : `Ask a follow-up about ${BRAND}…`} disabled={followUps >= FOLLOW_UP_LIMIT} aria-label="Ask a follow-up" maxLength={200} />
                      <button type="submit" className="btn primary send" aria-label="Send" disabled={!draft.trim() || typing || !askEngines.length}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
                      </button>
                    </form>
                  </div></div>
                </div>
              )}
            </div>
          </div>
        </section>
        <div className="fern-legal"><span>© Ferncroft</span><span>Privacy</span><span>Terms</span></div>
      </div>
    </div>
  );
}
