"use client";

import { ArrowRight, ArrowUpRight, Check, ChevronDown, Globe, Layers, ShieldCheck, Sparkles, X } from "lucide-react";
import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type MouseEventHandler,
  type ReactElement,
} from "react";
import type { IconType } from "react-icons";
import { SiClaude, SiGooglegemini, SiOpenai, SiPerplexity } from "react-icons/si";
import {
  floticPlatforms,
  floticQuestion,
  footerEngines,
  footerQuestionUrl,
  needsAnswer,
  onConsentChange,
  readChoice,
  saveChoices,
  trackEvent,
} from "./flotic-lib";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  asChild?: boolean;
  variant?: "default" | "outline" | "ghost" | "link";
  size?: "default" | "icon";
};

/** Small local button; `asChild` styles a single child element (e.g. an anchor). */
function Button({ asChild, variant = "default", size = "default", className, children, ...props }: ButtonProps) {
  const classes = ["fl-btn", `fl-btn-${variant}`, size === "icon" ? "fl-btn-icon" : "", className ?? ""].filter(Boolean).join(" ");
  if (asChild) {
    const child = Children.only(children);
    if (isValidElement(child)) {
      const el = child as ReactElement<{ className?: string }>;
      return cloneElement(el, { className: [classes, el.props.className].filter(Boolean).join(" ") });
    }
  }
  return <button type="button" className={classes} {...props}>{children}</button>;
}

const engines = ["ChatGPT", "Claude", "Gemini", "Perplexity"];

/** Brand marks with each service's own colour, shown beside its name. */
const engineLogos: Record<string, { Icon: IconType; color: string }> = {
  ChatGPT: { Icon: SiOpenai, color: "#0d0d0d" },
  Claude: { Icon: SiClaude, color: "#d97757" },
  Gemini: { Icon: SiGooglegemini, color: "#3c7bf4" },
  Perplexity: { Icon: SiPerplexity, color: "#1f8a95" },
};

function EngineLogo({ name }: { name: string }) {
  const logo = engineLogos[name];
  if (!logo) return null;
  const { Icon, color } = logo;
  return <span className="engine-logo" style={{ color }} aria-hidden="true"><Icon /></span>;
}
function placeholderClick(eventName: string, placement: string): MouseEventHandler<HTMLAnchorElement> {
  return (event) => { event.preventDefault(); void trackEvent(eventName, { placement }); };
}
function Wordmark() {
  return <a className="wordmark" href="/landing/floatic" aria-label="Flotic home"><Layers aria-hidden="true" /><span>flotic<span className="wordmark-period">.</span></span></a>;
}
export default function FloticLanding() {
  const [engine, setEngine] = useState("ChatGPT");
  const [answerOpen, setAnswerOpen] = useState(false);
  return <main className="flotic-page">
    <header className="site-header"><Wordmark />
      <nav aria-label="Main navigation"><a href="#the-footer">The footer</a><a href="#how-it-works">How it works</a><a href="#trust">Our approach</a></nav>
      <Button asChild variant="outline" className="nav-cta"><a href="#" onClick={placeholderClick("cta_click", "navigation")}>Get started <ArrowUpRight /></a></Button>
    </header>
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-text"><p className="eyebrow"><span className="status-dot" /> A new chapter for your website</p>
        <h1 id="hero-title">The default footer<br />for the <span>AI era.</span></h1>
        <p className="hero-description">The last thing on your page.<br />The first place for their next question.</p>
        <div className="hero-actions"><Button asChild className="flotic-button"><a href="#" onClick={placeholderClick("cta_click", "hero")}>Get a free brand check <ArrowUpRight /></a></Button><a className="text-link" href="#the-footer">Meet your new footer <ArrowRight /></a></div>
        <p className="micro-copy">Your brand. Your website. A whole new conversation.</p>
      </div>
      <div className="product-stage" id="the-footer">
        <div className="stage-caption"><span><span className="tiny-cross">+</span> THE FOOTER, REIMAGINED</span><span>INTERACTIVE EXAMPLE <ArrowUpRight /></span></div>
        <div className="website-demo">
          <div className="demo-browser"><div className="browser-dots"><i /><i /><i /></div><span><Globe /> form.studio</span><span className="browser-spacer" /></div>
          <div className="demo-site"><div className="demo-site-nav"><strong>form®</strong><span>Objects &nbsp;&nbsp; Studio &nbsp;&nbsp; Contact</span></div>
            <div className="demo-editorial"><div><p>LESS, BUT BETTER.</p><h2>Made for<br />every day.</h2><span>Considered objects. Lasting impressions.</span></div><div className="object-scene" role="img" aria-label="Sculptural monochrome pedestal with a brushed metal lamp"><div className="lamp-shade" /><div className="lamp-stem" /><div className="lamp-base" /><div className="pedestal" /></div></div>
            <div className="demo-site-bottom"><span>Objects with intention.</span><span>© form studio</span></div>
          </div>
          <div className="footer-demo"><div className="footer-demo-label"><Sparkles /><span>Curious about form?</span></div><div className="engine-buttons">{engines.map((name) => <Button key={name} variant="ghost" className={engine === name ? "engine active" : "engine"} onClick={() => { setEngine(name); setAnswerOpen(true); void trackEvent("engine_click", { engine: name }); }}><EngineLogo name={name} />{name}<ArrowUpRight /></Button>)}</div><span className="powered-by">by flotic.</span></div>
          {answerOpen && <div className="demo-answer" role="status"><div><Sparkles /><strong>{engine} · Example answer</strong><Button variant="ghost" size="icon" aria-label="Close example answer" onClick={() => setAnswerOpen(false)}><X /></Button></div><p>Form is an example design studio focused on considered, everyday objects. This is a preview of how an answer can appear beside your website.</p><small>Illustrative only · Not live engine output</small></div>}
        </div>
        <div className="stage-footnote"><span><Check /> One quiet row. Endless possibility.</span><a href="#how-it-works">Keep exploring <ChevronDown /></a></div>
      </div>
    </section>
    <section className="engine-band" aria-label="AI engines"><p>YOUR WEBSITE MEETS THEIR FAVOURITE AI.</p><div>{engines.map((name) => <span key={name}><EngineLogo name={name} />{name}</span>)}</div></section>
    <section className="story-section" id="how-it-works"><div className="section-heading"><p className="eyebrow">01 / A better ending</p><h2>A footer shouldn’t<br />be a dead end.</h2><p>Give your visitors somewhere to go next.<br />Without sending them somewhere else.</p></div><div className="feature-grid">
      <article><div className="feature-art row-art"><div /><div /><div className="mini-footer"><Sparkles /><span>Ask about your brand</span><ArrowUpRight /></div></div><span className="feature-number">01</span><h3>Small footprint.<br />New possibilities.</h3><p>A simple footer row that feels like part of your site. Not another pop-up competing for attention.</p></article>
      <article><div className="feature-art conversation-art"><span>What makes this brand different?</span><div><Sparkles /><span>A conversation starts here.<i /><i /></span></div></div><span className="feature-number">02</span><h3>Their questions.<br />Your home turf.</h3><p>Bring the questions people ask AI back to your website, with context close at hand.</p></article>
      <article><div className="feature-art insight-art"><div><span>YOUR BRAND, IN CONTEXT</span><ArrowUpRight /></div><div className="insight-lines"><i /><i /><i /><i /><i /><i /><i /></div><small>Illustrative view</small></div><span className="feature-number">03</span><h3>Don’t just wonder.<br />See the picture.</h3><p>Start with a brand check. Explore how your brand appears in AI answers and which sources get cited.</p></article>
    </div><article className="cdm-feature" aria-labelledby="cdm-feature-title"><Globe aria-hidden="true" /><div><span className="eyebrow">04 / CDM M2M <span className="feature-live"><span className="status-dot" /> Live</span></span><h3 id="cdm-feature-title">Not every conversation starts with a person.</h3><p>Flotic supports live machine-to-machine (M2M) conversations through CDM.</p></div></article></section>
    <section className="platforms-section" aria-labelledby="platforms-title"><div className="platforms-heading"><p className="eyebrow">02 / Where it runs</p><h2 id="platforms-title">Works where your<br />site already lives.</h2><p>WordPress, Shopify, Webflow, Framer, or code you wrote yourself.<br />The row takes your site’s colours and fonts, so it reads as part of the page.</p></div>
      <div className="platform-list">{floticPlatforms.map((platform, index) => <div key={platform.name}><span className="platform-index">{String(index + 1).padStart(2, "0")}</span><span><h3>{platform.name}</h3><p>{platform.note}</p></span></div>)}</div>
      <p className="platforms-footnote"><Check aria-hidden="true" /> One snippet. Your markup, your styles, your domain.</p>
    </section>
    <section className="principles-section" id="trust"><div><p className="eyebrow">03 / Quietly considered</p><h2>More intelligence.<br />Less interruption.</h2></div><div className="principle-list"><div><ShieldCheck /><span><h3>Clear about what you’re seeing.</h3><p>Examples stay examples. AI-generated answers keep their source and context.</p></span></div><div><Layers /><span><h3>Your site still feels like your site.</h3><p>A familiar place for a new kind of conversation.</p></span></div><div><Globe /><span><h3>Privacy isn’t an afterthought.</h3><p>Anonymous visit counts. Your choice on optional action analytics.</p></span></div></div></section>
    <section className="closing-section"><p className="eyebrow">THE NEXT CHAPTER STARTS AT THE BOTTOM.</p><h2>Make room for<br />what comes next.</h2><Button asChild className="flotic-button"><a href="#" onClick={placeholderClick("cta_click", "closing")}>Get a free brand check <ArrowUpRight /></a></Button><span>No noise. Just a better footer.</span></section>
    <footer className="site-footer"><div className="footer-top"><Wordmark /><p>The default footer for the AI era.</p><a href="#hero-title" className="back-top" aria-label="Back to top"><ArrowUpRight /></a></div>
      <section className="own-footer-widget" aria-labelledby="own-footer-title">
        <div className="own-footer-heading"><Sparkles aria-hidden="true" /><h2 id="own-footer-title">Ask AI about Flotic</h2><span>Starting with our own footer.</span></div>
        <p className="own-footer-question">{floticQuestion}</p>
        <div className="own-footer-engines">{footerEngines.map((service) => <Button asChild variant="outline" key={service.name}><a href={footerQuestionUrl(service)} target="_blank" rel="noopener noreferrer" onClick={() => { void trackEvent("engine_click", { engine: service.name, placement: "own_footer" }); }}><EngineLogo name={service.name} />{service.name}<ArrowUpRight aria-hidden="true" /></a></Button>)}</div>
        <p className="own-footer-disclosure">Opens the AI service in a new tab. Answers are generated there, not by Flotic; availability and sign-in requirements vary.</p>
      </section>
      <div className="footer-bottom"><span>© {new Date().getUTCFullYear()} Flotic</span><span>Built for the next chapter of the web.</span><Button variant="link" className="cookie-settings-link" onClick={() => window.dispatchEvent(new Event("flotic-open-consent-settings"))}>Cookie settings</Button></div></footer>
    <ConsentBanner />
  </main>;
}

function ConsentBanner() {
  const [open, setOpen] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);

  useEffect(() => {
    let mounted = true;
    void needsAnswer(["analytics"]).then((answerRequired) => {
      if (mounted) setOpen(answerRequired);
    });

    const unsubscribe = onConsentChange(() => {
      setAnalyticsEnabled(readChoice("analytics") === "granted");
    });
    const openSettings = () => {
      setAnalyticsEnabled(readChoice("analytics") === "granted");
      setPreferencesOpen(true);
      setOpen(true);
    };
    window.addEventListener("flotic-open-consent-settings", openSettings);

    return () => {
      mounted = false;
      unsubscribe();
      window.removeEventListener("flotic-open-consent-settings", openSettings);
    };
  }, []);

  function saveChoice(choice: "granted" | "denied") {
    saveChoices({ analytics: choice });
    setPreferencesOpen(false);
    setOpen(false);
  }

  if (!open) return null;

  return (
    <aside className="consent-panel" aria-label="Privacy choices">
      <div className="consent-copy">
        <p className="consent-kicker"><ShieldCheck aria-hidden="true" /> Your privacy choices</p>
        <h2>Choose what Flotic can measure.</h2>
        <p>
          Anonymous visit counts run without cookies. Optional action analytics stay off until you
          choose.
        </p>
        {preferencesOpen && (
          <label className="consent-preference">
            <span>
              <strong>Optional action analytics</strong>
              <small>CTA clicks, anchor choices, and the trust-section visit.</small>
            </span>
            <input
              type="checkbox"
              checked={analyticsEnabled}
              onChange={(event) => setAnalyticsEnabled(event.currentTarget.checked)}
            />
          </label>
        )}
      </div>
      <div className="consent-actions">
        {!preferencesOpen ? (
          <Button type="button" variant="link" className="consent-customize" onClick={() => setPreferencesOpen(true)}>
            Customize
          </Button>
        ) : (
          <Button type="button" variant="link" className="consent-customize" onClick={() => saveChoice(analyticsEnabled ? "granted" : "denied")}>
            Save choices
          </Button>
        )}
        <Button type="button" variant="outline" className="consent-reject" onClick={() => saveChoice("denied")}>
          Essential only
        </Button>
        <Button type="button" className="flotic-button consent-accept" onClick={() => saveChoice("granted")}>
          Allow analytics <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </aside>
  );
}
