"use client";

import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Globe,
  Layers,
  LoaderCircle,
  Lock,
  ScanSearch,
  ShieldCheck,
  MessagesSquare,
  Quote,
} from "lucide-react";
import {
  MotionConfig,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import Image from "next/image";
import { easeOut, Reveal, revealVariants, ScrollFade } from "./floatic-motion";
import WidgetDemo from "./WidgetDemo";
import { CompanyDetails, Copyright } from "./floatic-company";
import { showTestimonials, TESTIMONIALS, type Testimonial } from "./floatic-testimonials";
import VideoShowcase from "./VideoShowcase";
import { DropScene, ExpandPanel, PageRibbon, ProgressRail, SmoothScroll, WordFill } from "./floatic-scenes";
import {
  Children,
  cloneElement,
  useCallback,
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
  floaticPlatforms,
  floaticSiteKey,
  needsAnswer,
  onConsentChange,
  readChoice,
  saveChoices,
  trackEvent,
  widgetPricing,
  type AeoResult,
} from "./floatic-lib";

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
  return <a className="wordmark" href="/landing/floatic" aria-label="Floatic home"><Layers aria-hidden="true" /><span>floatic<span className="wordmark-period">.</span></span></a>;
}

function PlacementDiagram({ result }: { result: AeoResult }) {
  const isHero = result.placement === "hero";
  const widget = <div className="placement-widget"><MessagesSquare aria-hidden="true" /> Ask AI about {result.productName}<ArrowUpRight aria-hidden="true" /></div>;
  return (
    <div className={`placement-diagram ${isHero ? "is-hero" : "is-footer"}`} role="img" aria-label={`Example widget placement: ${isHero ? "below hero sign-up" : "in footer"}`}>
      <div className="placement-browser"><span>{result.domain}</span></div>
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
      <div className="checker-topline"><span><ScanSearch aria-hidden="true" /> AI presence checker</span><span className="checker-live">Live</span></div>
      <form className="checker-form" onSubmit={submit} noValidate>
        <div className="checker-fields">
          <label>Product name<input className="fl-input" value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Your product" autoComplete="organization" maxLength={80} disabled={loading} /></label>
          <label>Website<input className="fl-input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="yourproduct.com" inputMode="url" autoComplete="url" maxLength={2048} disabled={loading} /></label>
        </div>
        <Button type="submit" className="floatic-button checker-submit" disabled={loading}>
          {loading ? <LoaderCircle className="fl-spin" aria-hidden="true" /> : <ScanSearch aria-hidden="true" />}
          {loading ? "Checking AI presence…" : "Check my AI presence"}
          {!loading && <ArrowRight aria-hidden="true" />}
        </Button>
      </form>
      <p className="checker-privacy">3 free checks a week · No sign-up </p>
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

function planBodies() {
  const queryPrice = (widgetPricing.trackedQueryPriceCents / 100).toFixed(2);
  const free = widgetPricing.freeAiEnquiries;
  return [
    { key: "free", featured: false, body: <><span className="plan-label">YOUR STARTING POINT</span><h3>Free</h3><p className="plan-price">${widgetPricing.widgetPriceCents}<span>for the widget</span></p><p className="plan-description">A small addition to your site. A new way to ask.</p><ul><li><Check />{free} free AI enquiries</li><li><Check />Your site’s colours and fonts</li><li><Check />Hero or footer placement</li></ul><p className="plan-note">Your first {free} enquiries are included.</p></> },
    { key: "payg", featured: true, body: <><span className="plan-label">KEEP THE CONVERSATION GOING</span><h3>Pay as you go</h3><p className="plan-price">${queryPrice}<span>per tracked query</span></p><p className="plan-description">When your free enquiries end, only your usage grows.</p><ul><li><Check />Widget stays free</li><li><Check />Usage-based query pricing</li><li><Check />Same widget, same site identity</li></ul><p className="plan-note">Applies after the {free} free AI enquiries.</p></> },
    { key: "enterprise", featured: false, body: <><span className="plan-label">LOOK BEYOND THE CONVERSATION</span><h3>Enterprise</h3><p className="plan-price plan-price-custom">Let’s scope it<span>tailored pricing</span></p><p className="plan-description">A closer look at the questions your market isn’t answering.</p><ul><li><Check />AEO whitespace research</li><li><Check />Explore underserved topics and questions</li><li><Check />Research tailored to your product</li></ul><p className="plan-note">A research-led plan with scope agreed separately.</p></> },
  ];
}

function TestimonialCard({ t }: { t: Testimonial }) {
  const initials = t.name.split(" ").map((n) => n[0]).join("").slice(0, 2);
  return (
    <figure className="testimonial">
      <Quote className="testimonial-mark" aria-hidden="true" />
      <blockquote>{t.quote}</blockquote>
      <figcaption>
        <span className="testimonial-avatar" aria-hidden="true">{initials}</span>
        <span><strong>{t.name}</strong><small>{t.role}, {t.company} · {t.city}</small></span>
      </figcaption>
    </figure>
  );
}

function Pricing() {
  const free = widgetPricing.freeAiEnquiries;
  const plans = planBodies();
  const footnote = <p className="pricing-footnote">All prices in {widgetPricing.currency}. AEO research identifies opportunities, not guaranteed rankings.</p>;
  return (
    <section className="pricing-wrap" aria-labelledby="pricing-title">
      <DropScene
        anchorId="pricing"
        posters={plans.map((pl) => <article key={pl.key} className={`pricing-plan poster${pl.featured ? " pricing-plan-featured" : ""}`}>{pl.body}</article>)}
        posterNote={footnote}
        wallCards={showTestimonials ? TESTIMONIALS.map((t) => <TestimonialCard key={t.name} t={t} />) : undefined}
      >
        <div className="section-heading drop-heading"><p className="eyebrow">06 / Free to add. Fair to grow.</p><h2 id="pricing-title">The widget is free.<br /><span className="hero-serif">The conversation scales.</span></h2><p>Start with {free} free AI enquiries. Keep the widget free, then pay for tracked queries. Go deeper with Enterprise research.</p></div>
      </DropScene>
      {/* Small screens: no wall scene, the plans follow as a plain grid. */}
      <div className="pricing-section pricing-fallback">
        {showTestimonials && <div className="testimonial-grid">{TESTIMONIALS.map((t, i) => <Reveal key={t.name} from="up" delay={i * 0.1}><TestimonialCard t={t} /></Reveal>)}</div>}
        <div className="pricing-grid">
          {plans.map((pl, i) => <Reveal key={pl.key} as="article" from="up" amount={0.3} delay={i * 0.12} className={`pricing-plan${pl.featured ? " pricing-plan-featured" : ""}`}>{pl.body}</Reveal>)}
        </div>
        {footnote}
      </div>
    </section>
  );
}

/** Full-bleed light ribbon behind the header and hero: focuses in on load, drifts, and recedes on scroll. */
function HeroBackdrop() {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 1000], [0, 260]);
  const opacity = useTransform(scrollY, [0, 850], [1, 0]);
  // y + opacity only: scaling a full-screen image on scroll is costly on real GPUs.
  return (
    <motion.div className="hero-backdrop" aria-hidden="true" style={reduce ? undefined : { y, opacity }}>
      <motion.div
        className="hero-backdrop-img"
        // Opacity + scale only: a full-screen blur on load made the first scroll choppy.
        initial={reduce ? false : { opacity: 0, scale: 1.1 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.8, ease: easeOut, delay: 0.1 }}
      >
        <Image src="/landing_page.png" alt="" fill priority sizes="100vw" quality={82} />
      </motion.div>
    </motion.div>
  );
}

/** Sticky header that frosts once the page scrolls, with a thin reading-progress line. */
function SiteHeader() {
  const { scrollY, scrollYProgress } = useScroll();
  // Lightly sprung so it glides instead of stepping on each scroll event.
  const progress = useSpring(scrollYProgress, { stiffness: 320, damping: 40, restDelta: 0.0005 });
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (v) => setScrolled(v > 16));
  return (
    <>
    <motion.span className="scroll-progress" style={{ scaleX: progress }} aria-hidden="true" />
    <motion.div className={`header-shell${scrolled ? " is-scrolled" : ""}`} initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: easeOut }}>
      <header className="site-header"><Wordmark />
        <nav aria-label="Main navigation"><a href="#how-it-works">The widget</a><a href="#compatibility">Compatibility</a><a href="#pricing">Pricing</a></nav>
        <Button asChild variant="outline" className="nav-cta"><a href="/login" onClick={ctaClick("navigation")}>Get started <ArrowUpRight /></a></Button>
      </header>
    </motion.div>
    </>
  );
}

const heroLine = (delay: number) => ({
  hidden: { y: "110%" },
  show: { y: "0%", transition: { duration: 1.05, delay, ease: easeOut } },
});

/** Hero copy: staggered entrance on load, then drifts up and dims as the visitor scrolls past it. */
function Hero() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const textY = useTransform(scrollYProgress, [0, 1], [0, -110]);
  const textOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0]);
  return (
    <section className="hero" aria-labelledby="hero-title" ref={ref}>
      <motion.div className="hero-text" initial="hidden" animate="show" style={reduce ? undefined : { y: textY, opacity: textOpacity }}>
        <motion.p className="eyebrow" variants={revealVariants("left", 0.1)}>Small widget. Big conversations.</motion.p>
        <h1 id="hero-title">
          <span className="line-mask"><motion.span variants={heroLine(0.2)}>Floatic.</motion.span></span>
          <span className="line-mask"><motion.span className="hero-serif" variants={heroLine(0.32)}>Open the</motion.span></span>
          <span className="line-mask"><motion.span className="hero-serif" variants={heroLine(0.44)}>conversation.</motion.span></span>
        </h1>
        <motion.p className="hero-description" variants={revealVariants("up", 0.7)}>Give your visitors an AI-powered way to ask about your product, explore answers, and keep the conversation going. One widget, styled for your site. Free to add. Built to be asked.</motion.p>
        <motion.div variants={revealVariants("up", 0.85)}>
          <Button asChild className="floatic-button hero-cta"><a href="/login" onClick={ctaClick("hero")}>Meet your free widget <ArrowUpRight /></a></Button>
        </motion.div>
        <motion.div className="hero-proof" variants={revealVariants("fade", 1)}><span><Check /> {widgetPricing.freeAiEnquiries} free AI enquiries</span><span><Check /> Your colours. Your fonts.</span></motion.div>
      </motion.div>
      <div className="hero-checker">
        {/* Glow and light signature sit outside the dimmed body, so they light up while it's still dark. */}
        <motion.span
          className="checker-glow"
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.75, 0.25] }}
          transition={{ duration: 1.8, delay: 0.3, times: [0, 0.55, 1], ease: [0.45, 0, 0.2, 1] }}
        />
        <motion.div
          className="hero-checker-body"
          // Welcome light: starts dim in place and brightens slowly and evenly, no flicker.
          initial={{ opacity: 0.12 }}
          animate={{ opacity: 1 }} // opacity only: cheaper than a brightness filter, and looks the same on the dark page
          transition={{ duration: 1.1, delay: 0.3, ease: [0.45, 0, 0.2, 1] }}
        >
          <p className="checker-intro">Before you add it, find its place.</p><AeoChecker />
        </motion.div>
        <motion.span
          className="checker-signature"
          aria-hidden="true"
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: [0, 1, 0.3] }}
          transition={{ scaleX: { duration: 0.8, delay: 0.3, ease: [0.65, 0, 0.35, 1] }, opacity: { duration: 1.6, delay: 0.3, times: [0, 0.35, 1] } }}
        />
      </div>
    </section>
  );
}

/** Product shot: a fictional store with the real Ask AI widget UI, which visitors can try. */
function HeroShowcase() {
  const sectionRef = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start end", "start 0.2"] });
  const rotateX = useTransform(scrollYProgress, [0, 1], [24, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.88, 1]);
  const glow = useTransform(scrollYProgress, [0, 1], [0.15, 1]);
  const chipLeftX = useTransform(scrollYProgress, [0, 1], [-120, 0]);
  const chipRightX = useTransform(scrollYProgress, [0, 1], [120, 0]);
  const chipFloatY = useTransform(scrollYProgress, [0, 1], [80, 0]);

  return (
    <section className="showcase" ref={sectionRef} aria-labelledby="showcase-title">
      <Reveal className="showcase-caption" from="up" amount={0.6}>
        <p className="eyebrow">Try it · Interactive demo</p>
        <h2 id="showcase-title">This is the widget. <span className="hero-serif">Ask it something.</span></h2>
        <p>Ferncroft is a made-up plant shop. Its footer runs the same Ask AI widget you add to your site, in the store’s own colours and fonts. Pick a question, switch engines, ask a follow-up.</p>
      </Reveal>
      <motion.div className="showcase-glow" style={{ opacity: glow }} aria-hidden="true" />
      <motion.div className="showcase-stage" initial={{ opacity: 0, y: 120 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.05 }} transition={{ duration: 1.2, ease: easeOut }}>
        <motion.div className="showcase-frame" style={reduce ? undefined : { rotateX, scale }}>
          <div className="showcase-browser"><span><Lock aria-hidden="true" /> ferncroft.example</span><em>Demo</em></div>
          <WidgetDemo />
        </motion.div>
        <motion.div className="showcase-chip chip-left" style={reduce ? undefined : { x: chipLeftX, y: chipFloatY }} aria-hidden="true"><Check /> Store’s colours. Store’s fonts.</motion.div>
        <motion.div className="showcase-chip chip-right" style={reduce ? undefined : { x: chipRightX }} aria-hidden="true"><Quote /> Answers with citations</motion.div>
      </motion.div>
      <p className="showcase-note">Sample answers, written for this demo. On your site, answers come live from each engine’s official API.</p>
    </section>
  );
}

/** Loads the same Ask AI widget customers embed (public/widget/ask-ai.js) into our own footer. */
type AskAiWindow = Window & { __floaticAskAi?: boolean };

/** Injects the embed script; it renders into #floatic-ask-ai once per run (guarded by a window flag). */
function loadAskAiInto(anchor: HTMLElement) {
  if (anchor.querySelector("[data-floatic-ask-ai]")) return; // already rendered here
  document.querySelectorAll("script[data-floatic-loader]").forEach((s) => s.remove());
  delete (window as AskAiWindow).__floaticAskAi;
  const script = document.createElement("script");
  script.src = "/widget/ask-ai.js";
  script.async = true;
  script.dataset.siteKey = floaticSiteKey;
  script.dataset.anchor = "#floatic-ask-ai";
  script.dataset.floaticLoader = "";
  document.body.appendChild(script);
}

function FloaticAskAiWidget() {
  // Load whenever React creates the container (first mount, or a re-created node), so the
  // widget can never be left behind in a detached element with an empty box on the page.
  const anchorRef = useCallback((el: HTMLDivElement | null) => { if (el && floaticSiteKey) loadAskAiInto(el); }, []);
  useEffect(() => () => {
    document.querySelectorAll("script[data-floatic-loader]").forEach((s) => s.remove());
    document.querySelectorAll("#floatic-ask-ai [data-floatic-ask-ai]").forEach((el) => el.remove());
    delete (window as AskAiWindow).__floaticAskAi; // allow re-init on return
  }, []);
  if (!floaticSiteKey) return null;
  return (
    <section className="live-widget" aria-labelledby="live-widget-title">
      <Reveal className="live-widget-head" from="up" amount={0.6}>
        <span className="live-tag">Live widget</span>
        <p id="live-widget-title">This is the widget you add to your site. <span>Pick a question and see what ChatGPT and Claude say about Floatic.</span></p>
      </Reveal>
      <motion.div
        className="live-widget-frame"
        initial={{ opacity: 0.25, y: 28, filter: "brightness(0.35)" }}
        whileInView={{ opacity: 1, y: 0, filter: "brightness(1)", transitionEnd: { filter: "none" } }}
        viewport={{ once: true, amount: 0.35 }}
        transition={{ duration: 1.3, ease: [0.45, 0, 0.2, 1] }}
      >
        <span className="live-beam" aria-hidden="true" />
        {/* Solid background: the widget picks its text colour from the first opaque background behind it. */}
        <div id="floatic-ask-ai" className="own-footer-widget" ref={anchorRef} />
        <span className="panel-brackets live-brackets" aria-hidden="true" />
      </motion.div>
    </section>
  );
}

export default function FloaticLanding() {
  return <MotionConfig reducedMotion="user"><main className="floatic-page">
    <SmoothScroll />
    <HeroBackdrop />
    <PageRibbon />
    <SiteHeader />
    <Hero />
    <HeroShowcase />

    <section className="statement-section" aria-label="Why Floatic">
      <WordFill className="statement" text="Your visitors already have questions. Floatic gives them a place to ask, right on your site, in your colours, with answers that show their sources." />
    </section>

    <section className="logic-section" id="placement-logic" aria-labelledby="logic-title">
      <ScrollFade className="section-heading"><Reveal as="p" from="left" className="eyebrow">01 / A little intelligence, in the right place</Reveal><h2 id="logic-title">Your widget.<br />A natural fit.</h2><p>The widget is the product. The free AI presence check helps you choose where to introduce it: close to your sign-up, or in your footer.</p></ScrollFade>
      <div className="logic-grid">
        <Reveal as="article" from="left" amount={0.35}><span className="logic-index">STRONG AEO / 60–100</span><div className="logic-art hero-logic"><div className="logic-site-lines"><i /><i /></div><span>Sign up <ArrowUpRight /></span><Reveal inherit from="scale" delay={0.45} className="logic-widget"><MessagesSquare /> Ask AI <ArrowUpRight /></Reveal></div><h3>Bring answers into the hero.</h3><p>When AI engines already have clear product context, introduce the widget below your sign-up. Give curious visitors another way to explore your product.</p></Reveal>
        <Reveal as="article" from="right" amount={0.35} delay={0.1}><span className="logic-index">DEVELOPING AEO / 0–59</span><div className="logic-art footer-logic"><div className="logic-site-lines"><i /><i /><i /></div><Reveal inherit from="up" delay={0.6} className="logic-widget"><MessagesSquare /> Ask AI <ArrowUpRight /></Reveal></div><h3>Build from the footer.</h3><p>If your AI presence is still developing, introduce the same widget in your footer while you strengthen the product information available to answer engines.</p></Reveal>
      </div>
    </section>

    <section className="steps-section" id="how-it-works" aria-labelledby="steps-title">
      <ScrollFade className="section-heading"><Reveal as="p" from="left" className="eyebrow">02 / Made for the next question</Reveal><h2 id="steps-title">Less browsing.<br />More asking.</h2><p>Your product has a story. Floatic gives visitors a conversational way to explore it, with AI answers, citations, and room for the next question.</p></ScrollFade>
      <div className="steps-list">
        <ProgressRail className="steps-rail" />
        {[
          ["Make it part of your site.", "One snippet brings the widget to your website, with your colours and fonts."],
          ["Give curiosity a place.", "Visitors ask about your product and explore AI answers with citations and follow-up questions."],
          ["Start free. Keep talking.", `Your first ${widgetPricing.freeAiEnquiries} AI enquiries are free. After that, pay only for tracked queries.`],
        ].map(([title, body], i) => (
          <Reveal as="article" key={title} from="left" delay={i * 0.12} amount={0.6}><span>{String(i + 1).padStart(2, "0")}</span><div><h3>{title}</h3><p>{body}</p></div></Reveal>
        ))}
      </div>
      <Reveal as="article" from="scale" amount={0.4} className="cdm-feature" aria-labelledby="cdm-feature-title"><Globe aria-hidden="true" /><div><span className="eyebrow">CDM M2M <span className="feature-live">Live</span></span><h3 id="cdm-feature-title">Not every conversation starts with a person.</h3><p>Floatic also supports live machine-to-machine (M2M) conversations through CDM.</p></div></Reveal>
    </section>

    <VideoShowcase />

    <section className="platforms-section" id="compatibility" aria-labelledby="platforms-title">
      <div className="sticky-col"><Reveal from="left" className="platforms-heading"><p className="eyebrow">04 / Where it runs</p><h2 id="platforms-title">Your site stays<br />your site.</h2><p>WordPress, Shopify, Webflow, Framer, or code you wrote yourself. The widget takes your site’s colours and fonts, wherever it is placed.</p></Reveal></div>
      <div className="platform-list">{floaticPlatforms.map((p, i) => <Reveal key={p.name} from="right" delay={i * 0.07} amount={0.6}><span className="platform-index">{String(i + 1).padStart(2, "0")}</span><span><h3>{p.name}</h3><p>{p.note}</p></span><ArrowUpRight className="row-arrow" aria-hidden="true" /></Reveal>)}</div>
      <Reveal as="p" from="fade" className="platforms-footnote"><Check aria-hidden="true" /> One snippet. Your markup, your styles, your domain.</Reveal>
    </section>

    <section className="principles-section" aria-labelledby="principles-title">
      <div className="sticky-col"><Reveal from="left"><p className="eyebrow">05 / Quietly considered</p><h2 id="principles-title">Small footprint.<br />Real substance.</h2></Reveal></div>
      <div className="principle-list">
        <Reveal from="right" amount={0.5}><ScanSearch /><span><h3>A widget, not a redesign.</h3><p>Keep your website’s identity. Floatic takes your colours and fonts, wherever you place it.</p></span></Reveal>
        <Reveal from="right" amount={0.5} delay={0.08}><Layers /><span><h3>A smarter starting point.</h3><p>The free AI presence check adds context to your launch, with live engine answers behind its hero-or-footer recommendation.</p></span></Reveal>
        <Reveal from="right" amount={0.5} delay={0.16}><ShieldCheck /><span><h3>Your check, kept light.</h3><p>No account needed. A website’s result is kept for 7 days so repeat checks are instant, and your IP is stored only as a hash to apply the weekly limit.</p></span></Reveal>
      </div>
    </section>

    <Pricing />

    <div className="closing-wrap"><ExpandPanel className="closing-panel">
      <section className="closing-section"><Reveal as="p" from="fade" className="eyebrow">YOUR NEXT PRODUCT CONVERSATION STARTS HERE.</Reveal><Reveal from="scale" amount={0.6}><h2>Give curiosity<br />a conversation.</h2></Reveal><Reveal from="up" delay={0.2}><Button asChild className="floatic-button"><a href="/login" onClick={ctaClick("closing")}>Start with the free widget <ArrowUpRight /></a></Button></Reveal><span>Free widget. {widgetPricing.freeAiEnquiries} free AI enquiries. Then ${(widgetPricing.trackedQueryPriceCents / 100).toFixed(2)} per tracked query.</span></section>
    </ExpandPanel></div>

    <footer className="site-footer">
      <div className="footer-top"><Wordmark /><p>Small widget. Big conversations.</p><a href="#hero-title" className="back-top" aria-label="Back to top"><ArrowUpRight /></a></div>
      <FloaticAskAiWidget />
      <CompanyDetails extra={<button type="button" className="company-line company-link company-button" onClick={() => window.dispatchEvent(new Event("floatic-open-consent-settings"))}>Cookie settings</button>} />
      <div className="footer-bottom"><Copyright /><span className="footer-note">The widget above is the one you add to your site.</span></div>
    </footer>
    <ConsentBanner />
  </main></MotionConfig>;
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
    window.addEventListener("floatic-open-consent-settings", openSettings);
    return () => { mounted = false; unsubscribe(); window.removeEventListener("floatic-open-consent-settings", openSettings); };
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
        <h2>Choose what Floatic can measure.</h2>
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
        <Button className="floatic-button consent-accept" onClick={() => saveChoice("granted")}>Allow analytics <ArrowRight aria-hidden="true" /></Button>
      </div>
    </aside>
  );
}
