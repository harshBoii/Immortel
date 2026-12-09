"use client";

import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Globe,
  Layers,
  LoaderCircle,

  ScanSearch,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type FormEvent,
  type MouseEventHandler,
  type ReactElement,
} from "react";
import type { IconType } from "react-icons";
import { SiClaude, SiGooglegemini, SiOpenai, SiPerplexity } from "react-icons/si";
import {
  floticPlatforms,
  floticSiteKey,
  needsAnswer,
  onConsentChange,
  readChoice,
  saveChoices,
  trackEvent,
  widgetPricing,
  type AeoResult,
} from "./flotic-lib";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  asChild?: boolean;
  variant?: "default" | "outline" | "ghost" | "link";
  size?: "default" | "icon";
};

/** Small local button; `asChild` styles a single child element (e.g. an anchor). */
function Button({ asChild, variant = "default", size = "default", className, children, type = "button", ...props }: ButtonProps) {
  const classes = ["fl-btn", `fl-btn-${variant}`, size === "icon" ? "fl-btn-icon" : "", className ?? ""].filter(Boolean).join(" ");
  if (asChild) {
    const child = Children.only(children);
    if (isValidElement(child)) {
      const el = child as ReactElement<{ className?: string }>;
      return cloneElement(el, { className: [classes, el.props.className].filter(Boolean).join(" ") });
    }
  }
  return <button type={type} className={classes} {...props}>{children}</button>;
}

/** Brand marks with each service's own colour. */
const engineLogos: Record<string, { Icon: IconType; color: string }> = {
  CHATGPT: { Icon: SiOpenai, color: "#0d0d0d" },
  CLAUDE: { Icon: SiClaude, color: "#d97757" },
  GEMINI: { Icon: SiGooglegemini, color: "#3c7bf4" },
  PERPLEXITY: { Icon: SiPerplexity, color: "#1f8a95" },
};

function EngineLogo({ engine }: { engine: string }) {
  const logo = engineLogos[engine];
  if (!logo) return null;
  const { Icon, color } = logo;
  return <span className="engine-logo" style={{ color }} aria-hidden="true"><Icon /></span>;
}

/** CTAs go to sign-in; the click is recorded only if the visitor allowed analytics. */
function ctaClick(placement: string): MouseEventHandler<HTMLAnchorElement> {
  return () => { void trackEvent("cta_click", { placement }); };
}

function Wordmark() {
  return <a className="wordmark" href="/landing/floatic" aria-label="Flotic home"><Layers aria-hidden="true" /><span>flotic<span className="wordmark-period">.</span></span></a>;
}

function PlacementDiagram({ result }: { result: AeoResult }) {
  const isHero = result.placement === "hero";
  const widget = <div className="placement-widget"><Sparkles aria-hidden="true" /> Ask AI about {result.productName}<ArrowUpRight aria-hidden="true" /></div>;
  return (
    <div className={`placement-diagram ${isHero ? "is-hero" : "is-footer"}`} role="img" aria-label={`Example widget placement: ${isHero ? "below hero sign-up" : "in footer"}`}>
      <div className="placement-browser"><i /><i /><i /><span>{result.domain}</span></div>
      <div className="placement-page">
        <div className="placement-site-nav"><span>{result.productName}</span><i /></div>
        <div className="placement-hero-copy"><span>YOUR PRODUCT, ANSWERED.</span><strong>Meet your next<br />conversation.</strong><i /><i /></div>
        <div className="placement-signup">Sign up <ArrowUpRight aria-hidden="true" /></div>
        {isHero && widget}
        <div className="placement-content"><i /><i /><i /></div>
        {!isHero && widget}
      </div>
    </div>
  );
}

function AeoChecker() {
  const [productName, setProductName] = useState("");
  const [website, setWebsite] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AeoResult | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const name = productName.trim();
    const site = website.trim();
    if (name.length < 2) return setError("Enter your product name.");
    if (!/[a-z0-9-]\.[a-z]{2,}/i.test(site)) return setError("Enter your website, e.g. yourproduct.com.");
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/public/aeo-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productName: name, website: site }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.result) {
        setError(data.error ?? "We couldn’t complete this AI presence check. Your details are still here so you can try again.");
        return;
      }
      setResult(data.result as AeoResult);
      void trackEvent("aeo_check_complete", { placement: data.result.placement, cached: String(data.result.cached) });
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    } catch {
      setError("We couldn’t complete this AI presence check. Your details are still here so you can try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="checker-shell" id="checker">
      <div className="checker-topline"><span><ScanSearch aria-hidden="true" /> AI presence checker</span><span className="checker-live"><span className="status-dot" /> Live</span></div>
      <form className="checker-form" onSubmit={submit} noValidate>
        <div className="checker-fields">
          <label>Product name<input className="fl-input" value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Your product" autoComplete="organization" maxLength={80} disabled={loading} /></label>
          <label>Website<input className="fl-input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="yourproduct.com" inputMode="url" autoComplete="url" maxLength={2048} disabled={loading} /></label>
        </div>
        <Button type="submit" className="flotic-button checker-submit" disabled={loading}>
          {loading ? <LoaderCircle className="fl-spin" aria-hidden="true" /> : <ScanSearch aria-hidden="true" />}
          {loading ? "Checking AI presence…" : "Check my AI presence"}
          {!loading && <ArrowRight aria-hidden="true" />}
        </Button>
      </form>
      <p className="checker-privacy">3 free checks a week · No sign-up · Results kept 7 days per website</p>
      {loading && <div className="checker-loading" role="status"><span className="scan-line" /><p>Asking AI engines about your product and reading your site’s public signals. This takes up to a minute.</p></div>}
      {error && <p className="checker-error" role="alert">{error}</p>}
      {!result && !loading && <div className="checker-empty"><div><span>Strong AEO</span><strong>Below hero sign-up</strong></div><ArrowRight aria-hidden="true" /><div><span>Developing AEO</span><strong>Footer placement</strong></div></div>}
      {result && (
        <div className="checker-result" ref={resultRef} aria-live="polite">
          <div className="result-summary">
            <div className="score-block"><span>{result.score}</span><small>/100</small></div>
            <div><p className="result-kicker">{result.strength === "strong" ? "Strong AI presence" : "Developing AI presence"}</p><h2>{result.placement === "hero" ? "Place it below your hero sign-up." : "Start with your footer."}</h2></div>
          </div>
          <PlacementDiagram result={result} />
          <p className="result-copy">{result.summary}</p>
          {result.engines.length > 0 && (
            <ul className="result-engines" aria-label="Engine answers">
              {result.engines.map((e) => (
                <li key={e.engine} className={e.recognized ? "is-yes" : "is-no"}>
                  <EngineLogo engine={e.engine} /><span>{e.label}</span>
                  <small>{!e.answered ? "No answer" : e.recognized ? (e.ownSiteCited ? "Knows you · cites you" : "Knows you") : "Unclear"}</small>
                </li>
              ))}
            </ul>
          )}
          <ul className="result-signals">{result.signals.map((s) => <li key={s}><Check aria-hidden="true" /><span>{s}</span></li>)}</ul>
          <p className="result-disclaimer">
            A directional assessment of public signals and live engine answers, not a guarantee of AI rankings.
            {result.cached ? ` Result from ${new Date(result.checkedAt * 1000).toLocaleDateString()}; websites are re-checked after 7 days.` : ""}
            {` ${result.remaining} free check${result.remaining === 1 ? "" : "s"} left this week.`}
          </p>
        </div>
      )}
    </div>
  );
}

function Pricing() {
  const queryPrice = (widgetPricing.trackedQueryPriceCents / 100).toFixed(2);
  const free = widgetPricing.freeAiEnquiries;
  return (
    <section className="pricing-section" id="pricing" aria-labelledby="pricing-title">
      <div className="section-heading"><p className="eyebrow">05 / Free to add. Fair to grow.</p><h2 id="pricing-title">The widget is free.<br />The conversation scales.</h2><p>Start with {free} free AI enquiries. Keep the widget free, then pay for tracked queries. Go deeper with Enterprise research.</p></div>
      <div className="pricing-grid">
        <article className="pricing-plan"><span className="plan-label">YOUR STARTING POINT</span><h3>Free</h3><p className="plan-price">${widgetPricing.widgetPriceCents}<span>for the widget</span></p><p className="plan-description">A small addition to your site. A new way to ask.</p><ul><li><Check />{free} free AI enquiries</li><li><Check />Your site’s colours and fonts</li><li><Check />Hero or footer placement</li></ul><p className="plan-note">Your first {free} enquiries are included.</p></article>
        <article className="pricing-plan pricing-plan-featured"><span className="plan-label">KEEP THE CONVERSATION GOING</span><h3>Pay as you go</h3><p className="plan-price">${queryPrice}<span>per tracked query</span></p><p className="plan-description">When your free enquiries end, only your usage grows.</p><ul><li><Check />Widget stays free</li><li><Check />Usage-based query pricing</li><li><Check />Same widget, same site identity</li></ul><p className="plan-note">Applies after the {free} free AI enquiries.</p></article>
        <article className="pricing-plan"><span className="plan-label">LOOK BEYOND THE CONVERSATION</span><h3>Enterprise</h3><p className="plan-price plan-price-custom">Let’s scope it<span>tailored pricing</span></p><p className="plan-description">A closer look at the questions your market isn’t answering.</p><ul><li><Check />AEO whitespace research</li><li><Check />Explore underserved topics and questions</li><li><Check />Research tailored to your product</li></ul><p className="plan-note">A research-led plan with scope agreed separately.</p></article>
      </div>
      <p className="pricing-footnote">All prices in {widgetPricing.currency}. AEO research identifies opportunities, not guaranteed rankings.</p>
    </section>
  );
}

/** Loads the same Ask AI widget customers embed (public/widget/ask-ai.js) into our own footer. */
function FloticAskAiWidget() {
  useEffect(() => {
    if (!floticSiteKey) return;
    const script = document.createElement("script");
    script.src = "/widget/ask-ai.js";
    script.async = true;
    script.dataset.siteKey = floticSiteKey;
    script.dataset.anchor = "#flotic-ask-ai";
    document.body.appendChild(script);
    return () => {
      script.remove();
      document.querySelectorAll("#flotic-ask-ai [data-immortel-ask-ai]").forEach((el) => el.remove());
      delete (window as Window & { __immortelAskAi?: boolean }).__immortelAskAi; // allow re-init on return
    };
  }, []);
  if (!floticSiteKey) return null;
  return <div id="flotic-ask-ai" className="own-footer-widget" />;
}

export default function FloticLanding() {
  return <main className="flotic-page">
    <header className="site-header"><Wordmark />
      <nav aria-label="Main navigation"><a href="#how-it-works">The widget</a><a href="#compatibility">Compatibility</a><a href="#pricing">Pricing</a></nav>
      <Button asChild variant="outline" className="nav-cta"><a href="/login" onClick={ctaClick("navigation")}>Get started <ArrowUpRight /></a></Button>
    </header>

    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-text"><p className="eyebrow"><span className="status-dot" /> Small widget. Big conversations.</p>
        <h1 id="hero-title">Flotic.<br /><span>Open the<br />conversation.</span></h1>
        <p className="hero-description">Give your visitors an AI-powered way to ask about your product, explore answers, and keep the conversation going. One widget, styled for your site. Free to add. Built to be asked.</p>
        <Button asChild className="flotic-button hero-cta"><a href="/login" onClick={ctaClick("hero")}>Meet your free widget <ArrowUpRight /></a></Button>
        <div className="hero-proof"><span><Check /> {widgetPricing.freeAiEnquiries} free AI enquiries</span><span><Check /> Your colours. Your fonts.</span></div>
      </div>
      <div className="hero-checker"><p className="checker-intro">Before you add it, find its place.</p><AeoChecker /></div>
    </section>

    <section className="logic-section" id="placement-logic" aria-labelledby="logic-title">
      <div className="section-heading"><p className="eyebrow">01 / A little intelligence, in the right place</p><h2 id="logic-title">Your widget.<br />A natural fit.</h2><p>The widget is the product. The free AI presence check helps you choose where to introduce it: close to your sign-up, or in your footer.</p></div>
      <div className="logic-grid">
        <article><span className="logic-index">STRONG AEO / 60–100</span><div className="logic-art hero-logic"><div className="logic-site-lines"><i /><i /></div><span>Sign up <ArrowUpRight /></span><div className="logic-widget"><Sparkles /> Ask AI <ArrowUpRight /></div></div><h3>Bring answers into the hero.</h3><p>When AI engines already have clear product context, introduce the widget below your sign-up. Give curious visitors another way to explore your product.</p></article>
        <article><span className="logic-index">DEVELOPING AEO / 0–59</span><div className="logic-art footer-logic"><div className="logic-site-lines"><i /><i /><i /></div><div className="logic-widget"><Sparkles /> Ask AI <ArrowUpRight /></div></div><h3>Build from the footer.</h3><p>If your AI presence is still developing, introduce the same widget in your footer while you strengthen the product information available to answer engines.</p></article>
      </div>
    </section>

    <section className="steps-section" id="how-it-works" aria-labelledby="steps-title">
      <div className="section-heading"><p className="eyebrow">02 / Made for the next question</p><h2 id="steps-title">Less browsing.<br />More asking.</h2><p>Your product has a story. Flotic gives visitors a conversational way to explore it, with AI answers, citations, and room for the next question.</p></div>
      <div className="steps-list">
        <article><span>01</span><div><h3>Make it part of your site.</h3><p>One snippet brings the widget to your website, with your colours and fonts.</p></div></article>
        <article><span>02</span><div><h3>Give curiosity a place.</h3><p>Visitors ask about your product and explore AI answers with citations and follow-up questions.</p></div></article>
        <article><span>03</span><div><h3>Start free. Keep talking.</h3><p>Your first {widgetPricing.freeAiEnquiries} AI enquiries are free. After that, pay only for tracked queries.</p></div></article>
      </div>
      <article className="cdm-feature" aria-labelledby="cdm-feature-title"><Globe aria-hidden="true" /><div><span className="eyebrow">CDM M2M <span className="feature-live"><span className="status-dot" /> Live</span></span><h3 id="cdm-feature-title">Not every conversation starts with a person.</h3><p>Flotic also supports live machine-to-machine (M2M) conversations through CDM.</p></div></article>
    </section>

    <section className="platforms-section" id="compatibility" aria-labelledby="platforms-title">
      <div className="platforms-heading"><p className="eyebrow">03 / Where it runs</p><h2 id="platforms-title">Your site stays<br />your site.</h2><p>WordPress, Shopify, Webflow, Framer, or code you wrote yourself. The widget takes your site’s colours and fonts, wherever it is placed.</p></div>
      <div className="platform-list">{floticPlatforms.map((p, i) => <div key={p.name}><span className="platform-index">{String(i + 1).padStart(2, "0")}</span><span><h3>{p.name}</h3><p>{p.note}</p></span></div>)}</div>
      <p className="platforms-footnote"><Check aria-hidden="true" /> One snippet. Your markup, your styles, your domain.</p>
    </section>

    <section className="principles-section" aria-labelledby="principles-title">
      <div><p className="eyebrow">04 / Quietly considered</p><h2 id="principles-title">Small footprint.<br />Real substance.</h2></div>
      <div className="principle-list">
        <div><ScanSearch /><span><h3>A widget, not a redesign.</h3><p>Keep your website’s identity. Flotic takes your colours and fonts, wherever you place it.</p></span></div>
        <div><Layers /><span><h3>A smarter starting point.</h3><p>The free AI presence check adds context to your launch, with live engine answers behind its hero-or-footer recommendation.</p></span></div>
        <div><ShieldCheck /><span><h3>Your check, kept light.</h3><p>No account needed. A website’s result is kept for 7 days so repeat checks are instant, and your IP is stored only as a hash to apply the weekly limit.</p></span></div>
      </div>
    </section>

    <Pricing />

    <section className="closing-section"><p className="eyebrow">YOUR NEXT PRODUCT CONVERSATION STARTS HERE.</p><h2>Give curiosity<br />a conversation.</h2><Button asChild className="flotic-button"><a href="/login" onClick={ctaClick("closing")}>Start with the free widget <ArrowUpRight /></a></Button><span>Free widget. {widgetPricing.freeAiEnquiries} free AI enquiries. Then ${(widgetPricing.trackedQueryPriceCents / 100).toFixed(2)} per tracked query.</span></section>

    <footer className="site-footer">
      <div className="footer-top"><Wordmark /><p>Small widget. Big conversations.</p><a href="#hero-title" className="back-top" aria-label="Back to top"><ArrowUpRight /></a></div>
      <FloticAskAiWidget />
      <div className="footer-bottom"><span>© {new Date().getUTCFullYear()} Flotic</span><span className="footer-note">The widget above is the one you add to your site.</span><Button variant="link" className="cookie-settings-link" onClick={() => window.dispatchEvent(new Event("flotic-open-consent-settings"))}>Cookie settings</Button></div>
    </footer>
    <ConsentBanner />
  </main>;
}

function ConsentBanner() {
  const [open, setOpen] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);

  useEffect(() => {
    let mounted = true;
    void needsAnswer(["analytics"]).then((answerRequired) => { if (mounted) setOpen(answerRequired); });
    const unsubscribe = onConsentChange(() => setAnalyticsEnabled(readChoice("analytics") === "granted"));
    const openSettings = () => { setAnalyticsEnabled(readChoice("analytics") === "granted"); setPreferencesOpen(true); setOpen(true); };
    window.addEventListener("flotic-open-consent-settings", openSettings);
    return () => { mounted = false; unsubscribe(); window.removeEventListener("flotic-open-consent-settings", openSettings); };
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
        <p>Anonymous visit counts run without cookies. Optional action analytics stay off until you choose.</p>
        {preferencesOpen && (
          <label className="consent-preference">
            <span><strong>Optional action analytics</strong><small>CTA clicks, completed checks, and navigation choices.</small></span>
            <input type="checkbox" checked={analyticsEnabled} onChange={(e) => setAnalyticsEnabled(e.currentTarget.checked)} />
          </label>
        )}
      </div>
      <div className="consent-actions">
        {!preferencesOpen
          ? <Button variant="link" className="consent-customize" onClick={() => setPreferencesOpen(true)}>Customize</Button>
          : <Button variant="link" className="consent-customize" onClick={() => saveChoice(analyticsEnabled ? "granted" : "denied")}>Save choices</Button>}
        <Button variant="outline" className="consent-reject" onClick={() => saveChoice("denied")}>Essential only</Button>
        <Button className="flotic-button consent-accept" onClick={() => saveChoice("granted")}>Allow analytics <ArrowRight aria-hidden="true" /></Button>
      </div>
    </aside>
  );
}
