'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { LazyMotion, domAnimation, m } from 'framer-motion';
import { Check } from 'lucide-react';
import { GoogleButton, GoogleMark, GOOGLE_ERRORS } from '@/app/components/common/GoogleButton';
import {
  APP_TIERS,
  getSignupTier,
  normalizeTier,
  widgetPricing,
  type SignupTierId,
} from '@/lib/subscription/signup-tiers';

type StepId = 'account' | 'company' | 'site' | 'plan' | 'launch' | 'payment';

const easeMist = [0.17, 0.99, 0.28, 1] as const;
const AUTH_SUBMIT_GLASS_CLASS =
  'relative w-full overflow-hidden rounded-xl border border-white/35 bg-gradient-to-r from-[var(--sibling-primary)]/78 to-[var(--sibling-primary-dark)]/82 py-3.5 font-semibold text-primary-foreground backdrop-blur-[var(--glass-blur)] backdrop-saturate-[var(--glass-saturate)] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_6px_24px_-2px_rgba(21,29,53,0.12)] transition-all hover:border-white/45 hover:from-[var(--sibling-primary)]/88 hover:to-[var(--sibling-primary-dark)]/90 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_10px_32px_-2px_rgba(21,29,53,0.16)] dark:border-white/15 dark:from-[var(--sibling-primary)]/72 dark:to-[var(--sibling-primary-dark)]/76 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_6px_28px_-2px_rgba(0,0,0,0.45)] dark:hover:border-white/25 disabled:cursor-not-allowed disabled:opacity-50 [text-shadow:0_1px_2px_rgba(0,0,0,0.18)]';

/**
 * Unfinished-signup draft, kept in this browser so someone who leaves mid-way comes back
 * to the step they reached. The password is never stored: they re-enter it on step 1.
 */
const DRAFT_KEY = 'floatic.signup-draft.v1';
const DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;

type SignupDraft = {
  savedAt: number;
  furthestStep: StepId;
  email: string;
  companyName: string;
  companyDomain: string;
  websiteUrl: string;
  selectedPlan: SignupTierId | null;
};

function readDraft(): SignupDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as SignupDraft;
    if (!d?.email || Date.now() - d.savedAt > DRAFT_TTL_MS) {
      window.localStorage.removeItem(DRAFT_KEY);
      return null;
    }
    return d;
  } catch {
    return null;
  }
}

function RegisterPageContent() {
  const searchParams = useSearchParams();

  const [step, setStep] = useState<StepId>('account');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [companyName, setCompanyName] = useState('');
  const [companyDomain, setCompanyDomain] = useState('');


  const [websiteUrl, setWebsiteUrl] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Stored after successful registration — used by payment step
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);

  // Same three plans as the landing pricing cards. Every choice saves a card.
  // Pay as you go by default: everyone starts with free enquiries, then pays per tracked query.
  const [selectedPlan, setSelectedPlan] = useState<SignupTierId | null>('payg');

  // payment step is the last real step but we don't include it in the
  // progress bar denominator — it's a "done, now pay" confirmation screen.
  const stepOrder: StepId[] = useMemo(
    () => ['account', 'company', 'site', 'plan', 'launch', 'payment'],
    []
  );
  const stepIndex = stepOrder.indexOf(step);

  // Furthest step reached; on return we jump back there once the password is re-entered.
  const [furthestStep, setFurthestStep] = useState<StepId>('account');
  const [draftLoaded, setDraftLoaded] = useState(false);
  // Signing up with Google: the email is Google's (locked) and no password is asked.
  const [googleSignup, setGoogleSignup] = useState<{ email: string; name: string } | null>(null);

  useEffect(() => {
    const flag = searchParams?.get('google');
    if (flag && GOOGLE_ERRORS[flag]) setError(GOOGLE_ERRORS[flag]);
    let alive = true;
    fetch('/api/auth/google/pending', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: { google: { email: string; name: string } | null }) => {
        if (!alive || !d.google) return;
        setGoogleSignup(d.google);
        setEmail(d.google.email);
        setSuccess(`Signed in with Google as ${d.google.email}. No password needed.`);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [searchParams]);

  async function forgetGoogle() {
    await fetch('/api/auth/google/pending', { method: 'DELETE' }).catch(() => {});
    setGoogleSignup(null);
    setEmail('');
    setSuccess(null);
  }

  useEffect(() => {
    const d = readDraft();
    if (d) {
      setEmail(d.email);
      setCompanyName(d.companyName);
      setCompanyDomain(d.companyDomain);
      setWebsiteUrl(d.websiteUrl);
      setSelectedPlan(d.selectedPlan ? normalizeTier(d.selectedPlan) : 'payg');
      // Older drafts may point at steps that no longer exist (e.g. the removed CMS step).
      const restored = d.furthestStep === 'payment' ? 'launch' : d.furthestStep;
      setFurthestStep(stepOrder.includes(restored) ? restored : 'site');
      if (d.furthestStep !== 'account') {
        setSuccess('Welcome back! Enter your password and we\'ll take you to where you left off.');
      }
    }
    setDraftLoaded(true);
  }, [stepOrder]);

  useEffect(() => {
    if (stepOrder.indexOf(step) > stepOrder.indexOf(furthestStep)) setFurthestStep(step);
  }, [step, furthestStep, stepOrder]);

  useEffect(() => {
    if (!draftLoaded || !email.trim()) return;
    const draft: SignupDraft = {
      savedAt: Date.now(),
      furthestStep,
      email: email.trim(),
      companyName,
      companyDomain,
      websiteUrl,
      selectedPlan,
    };
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* storage full or blocked: resuming just won't be available */
    }
  }, [
    draftLoaded,
    furthestStep,
    email,
    companyName,
    companyDomain,
    websiteUrl,
    selectedPlan,
  ]);

  // Progress only counts the first 6 steps (account → launch).
  // The payment step shows 100% progress.
  const PROGRESS_STEPS = 5;
  const progressIndex = Math.min(stepIndex, PROGRESS_STEPS - 1);
  const progress = progressIndex / (PROGRESS_STEPS - 1);

  const stepMeta = useMemo(() => {
    const meta: Record<StepId, { title: string; subtitle: string }> = {
      account: {
        title: "Let's spin up your HQ",
        subtitle: 'Two inputs. Zero drama. We move.',
      },
      company: {
        title: "Tell me who we're building for",
        subtitle: "Name + domain = your brand's home base.",
      },
      site: {
        title: 'Connect the dots',
        subtitle: 'Drop your website. It powers the auto-setup.',
      },
      plan: {
        title: 'Pick your plan',
        subtitle: 'The widget is free. Pick how you want to grow. You can change later.',
      },
      launch: {
        title: 'Review, then save a card',
        subtitle: 'Nothing is charged today. Your workspace opens once the card is saved.',
      },
      payment: {
        title: 'One last step: save a card',
        subtitle: 'Your account is ready. Save a card to open your workspace. Nothing is charged today.',
      },
    };
    return meta[step];
  }, [step]);

  function goNext() {
    setError(null);
    setSuccess(null);
    const next = stepOrder[stepIndex + 1];
    if (next) setStep(next);
  }

  function goBack() {
    setError(null);
    setSuccess(null);
    // Disallow going back from payment step — account already created
    if (step === 'payment') return;
    const prev = stepOrder[stepIndex - 1];
    if (prev) setStep(prev);
  }

  function validateStep(current: StepId): string | null {
    if (current === 'account') {
      if (!email.trim()) return 'Email is required.';
      if (!googleSignup && (!password || password.length < 8)) return 'Password must be at least 8 characters.';
    }
    if (current === 'company') {
      if (!companyName.trim()) return 'Company name is required.';
      if (!companyDomain.trim()) return 'Company domain is required (e.g. example.com).';
    }
    if (current === 'site') {
      if (!websiteUrl.trim()) return 'Website URL is required.';
    }
    if (current === 'plan') {
      if (!selectedPlan) return 'Pick a plan to continue.';
    }
    return null;
  }

  async function handleContinue() {
    const msg = validateStep(step);
    if (msg) {
      setError(msg);
      return;
    }

    let resumingAccount = false;
    if (step === 'account') {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/auth/check-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim() }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data?.available === false) {
          // A finished account: the saved draft is no longer needed.
          if (data?.code === 'EMAIL_EXISTS') {
            try {
              window.localStorage.removeItem(DRAFT_KEY);
            } catch {}
            setFurthestStep('account');
          }
          setError(
            data?.code === 'EMAIL_EXISTS'
              ? 'This email is already registered. Please log in instead.'
              : (data?.error ?? 'Could not verify email. Please try again.')
          );
          return;
        }
        resumingAccount = data?.resuming === true;
      } catch {
        setError('Could not verify email. Please try again.');
        return;
      } finally {
        setLoading(false);
      }
    }

    // Coming back to an unfinished signup: skip straight to the furthest step reached.
    if (step === 'account' && stepOrder.indexOf(furthestStep) > 1) {
      setError(null);
      setSuccess(
        'Picked up where you left off.'
      );
      setStep(furthestStep);
      return;
    }
    if (step === 'account' && resumingAccount) {
      setSuccess('Welcome back. Let\'s finish setting up your account.');
      setStep('company');
      return;
    }

    goNext();
  }

  // Called at the 'launch' review step.
  // Creates the company (status: PENDING) and gets back a Razorpay card-save checkoutUrl.
  async function handleStartSetup() {
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const registerRes = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email,
          password: googleSignup ? undefined : password,
          google: Boolean(googleSignup),
          companyName,
          companyDomain,
          websiteUrl,
          // CMS is no longer asked at signup; it can be connected later in the workspace.
          cmsChoice: 'None',
          plan: selectedPlan,
        }),
      });

      const registerData = await registerRes.json().catch(() => ({}));

      if (!registerRes.ok) {
        setError(registerData?.error ?? 'Signup failed. Please try again.');
        setLoading(false);
        return;
      }

      if (!registerData?.checkoutUrl) {
        setError(registerData?.error ?? 'Signup failed. Please try again.');
        setLoading(false);
        return;
      }

      setCheckoutUrl(registerData.checkoutUrl);
      goNext(); // → 'payment' (only visible for a moment, with a fallback button)
      // Straight to Razorpay's card form: no extra click between review and card entry.
      window.location.href = registerData.checkoutUrl;
    } catch (e) {
      console.error(e);
      setError('Something went sideways. Try again.');
    } finally {
      setLoading(false);
    }
  }

  // Called at the 'payment' step — sends user to the Razorpay card form.
  function handleGoToPayment() {
    if (!checkoutUrl) return;
    window.location.href = checkoutUrl;
  }

  const selectedTier = selectedPlan ? getSignupTier(selectedPlan) : null;

  const review = useMemo(() => {
    const planLabel = selectedTier ? selectedTier.name : '—';
    return [
      { k: 'Email', v: email.trim() || '—' },
      { k: 'Company', v: companyName.trim() || '—' },
      { k: 'Domain', v: companyDomain.trim() || '—' },
      { k: 'Plan', v: planLabel },
      { k: 'Website', v: websiteUrl.trim() || '—' },
    ];
  }, [email, companyName, companyDomain, websiteUrl, selectedTier]);

  return (
    <LazyMotion features={domAnimation} strict>
      <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-gradient-to-br from-background via-background to-primary/5 px-6 py-10 text-foreground lg:py-0">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.6]"
          style={{
            background:
              'radial-gradient(ellipse 60% 60% at 18% 22%, color-mix(in srgb, var(--alien-glow-green) 10%, transparent), transparent 62%), radial-gradient(ellipse 55% 55% at 78% 72%, color-mix(in srgb, var(--sibling-primary) 10%, transparent), transparent 60%)',
          }}
          aria-hidden
        />

        <div className="mx-auto grid w-full max-w-6xl items-center gap-8 lg:grid-cols-[0.95fr_1.05fr]">
          {/* Left: asymmetrical aesthetic panel */}
          <m.div
            initial={{ opacity: 0, x: -22, filter: 'blur(10px)' }}
            animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.75, ease: easeMist }}
            className="relative hidden text-foreground lg:block"
          >
            <div className="absolute -left-8 top-10 h-64 w-64 rounded-full bg-[var(--alien-glow-green)]/10 blur-3xl" />
            <div className="absolute left-32 top-52 h-56 w-56 rounded-full bg-[var(--sibling-primary)]/10 blur-3xl" />

            <div className="relative">
              <div className="mb-6">
                <div className="text-xs font-mono tracking-[0.22em] uppercase text-muted-foreground">
                  Onboarding protocol
                </div>
                <div className="mt-3 text-4xl font-bold tracking-tight">
                  Make your brand
                  <br />
                  <span className="text-[var(--sibling-primary)]">AI‑native</span>.
                </div>
                <p className="mt-3 max-w-md text-muted-foreground">
                  We'll pull your website into a clean company profile, then spin up GEO setup so you
                  can start shipping.
                </p>
              </div>

              <div className="grid gap-4">
                <AestheticCard
                  title="Stepwise, not stressful"
                  body="No step has more than 4 inputs. Your brain stays unbothered."
                  tone="green"
                  floatDelay={0}
                />
                <div className="grid grid-cols-2 gap-4">
                  <AestheticCard
                    title="₹0 today"
                    body="The widget is free. A ₹1 card check is refunded right away; usage is billed only after your free enquiries."
                    tone="purple"
                    floatDelay={0.05}
                    className="translate-y-4"
                  />
                  <AestheticCard
                    title="Auto-seed"
                    body="One click → we call GEO auto-seed."
                    tone="orange"
                    floatDelay={0.1}
                    className="-translate-y-2"
                  />
                </div>
              </div>

              <div className="mt-8 flex items-center gap-3 text-sm">
                <Link href="/landing" className="text-muted-foreground hover:text-foreground hover:underline">
                  ← Back to landing
                </Link>
                <span className="text-muted-foreground/50">·</span>
                <Link href="/login" className="text-primary hover:underline">
                  Already in? Login →
                </Link>
              </div>
            </div>
          </m.div>

          {/* Right: centered wizard card */}
          <m.div
            initial={{ opacity: 0, y: 18, filter: 'blur(10px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.75, ease: easeMist, delay: 0.05 }}
            className="flex min-h-[72vh] items-center justify-center"
          >
            <div
              className={`w-full ${step === 'plan' ? 'max-w-2xl' : 'max-w-xl'}`}
            >
              <div className="mb-5 flex items-center justify-between gap-4">
                <div className="flex flex-col">
                  <div className="text-sm text-muted-foreground">Floatic onboarding</div>
                  <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
                    {stepMeta.title}
                  </h1>
                  <p className="mt-1 text-muted-foreground">{stepMeta.subtitle}</p>
                </div>
                <div className="hidden sm:flex items-center gap-2 text-sm lg:hidden">
                  <Link href="/login" className="text-primary hover:underline">
                    Already in? Login →
                  </Link>
                </div>
              </div>

              <div className="glass-card login-card-alien p-6 md:p-8">
                <div className="flex items-center justify-between gap-4">
                  <div className="text-xs font-mono tracking-widest text-muted-foreground uppercase">
                    {step === 'payment'
                      ? 'Account created ✓'
                      : `Step ${stepIndex + 1} / ${PROGRESS_STEPS}`}
                  </div>
                  <div className="h-2 w-44 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[var(--sibling-primary)] via-violet-500 to-blue-500 transition-all duration-500"
                      style={{ width: step === 'payment' ? '100%' : `${Math.round(progress * 100)}%` }}
                    />
                  </div>
                </div>

                {error ? (
                  <div className="mt-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    {error}
                  </div>
                ) : null}
                {success ? (
                  <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">
                    {success}
                  </div>
                ) : null}

                <div className="mt-6 grid gap-4">
                  {step === 'account' ? (
                    googleSignup ? (
                      <div className="flex flex-col gap-3 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white">
                            <GoogleMark />
                          </span>
                          <div>
                            <div className="text-sm font-semibold text-foreground">{googleSignup.email}</div>
                            <div className="text-xs text-muted-foreground">Signed in with Google. You&apos;ll use Google to log in.</div>
                          </div>
                        </div>
                        <button type="button" onClick={() => void forgetGoogle()} className="text-left text-xs text-muted-foreground hover:text-foreground hover:underline">
                          Use a different email
                        </button>
                      </div>
                    ) : (
                    <div className="grid gap-4">
                      <GoogleButton intent="signup" />
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="h-px flex-1 bg-[var(--glass-border)]" />
                        or sign up with email
                        <span className="h-px flex-1 bg-[var(--glass-border)]" />
                      </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Field label="Email" hint="Where we send the good stuff">
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setError(null);
                          }}
                          placeholder="you@company.com"
                          className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                        />
                      </Field>
                      <Field label="Password" hint="8+ chars. Make it strong-ish.">
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                        />
                      </Field>
                    </div>
                    </div>
                    )
                  ) : null}

                  {step === 'company' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Field label="Company name" hint="What should we call you?">
                        <input
                          type="text"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="Floatic"
                          className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                        />
                      </Field>
                      <Field label="Company domain" hint="No https. Just the domain.">
                        <input
                          type="text"
                          value={companyDomain}
                          onChange={(e) => setCompanyDomain(e.target.value)}
                          placeholder="floatic.com"
                          className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                        />
                      </Field>
                    </div>
                  ) : null}

                  {step === 'site' ? (
                    <div className="grid gap-4">
                      <Field label="Website URL" hint="This powers the auto-setup.">
                        <input
                          type="text"
                          value={websiteUrl}
                          onChange={(e) => setWebsiteUrl(e.target.value)}
                          placeholder="https://your-site.com"
                          className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                        />
                      </Field>
                    </div>
                  ) : null}

                  {step === 'plan' ? (
                    <div className="grid gap-4">
                      <div role="radiogroup" aria-label="Plan" className="grid gap-3">
                        {APP_TIERS.map((tier) => {
                          const selected = selectedPlan === tier.id;
                          return (
                            <button
                              key={tier.id}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setSelectedPlan(tier.id)}
                              className={`grid w-full gap-4 rounded-xl border p-5 text-left transition-all sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-6 ${
                                selected
                                  ? 'border-[var(--sibling-primary)] bg-[var(--sibling-primary)]/10 ring-2 ring-[var(--sibling-primary)]/40'
                                  : 'border-[var(--glass-border)] bg-[var(--glass-hover)] hover:border-[var(--sibling-primary)]/40'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                                  {tier.label}
                                </span>
                                <div className="mt-1.5 text-lg font-semibold text-foreground">
                                  {tier.name}
                                </div>
                                <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                                  <span className="whitespace-nowrap text-2xl font-semibold text-foreground">
                                    {tier.price}
                                  </span>
                                  <span className="text-sm text-muted-foreground">{tier.priceUnit}</span>
                                </div>
                                <p className="mt-2 text-sm leading-snug text-muted-foreground">
                                  {tier.description}
                                </p>
                              </div>
                              <div className="flex min-w-0 flex-col justify-between gap-3 sm:border-l sm:border-[var(--glass-border)] sm:pl-6">
                                <ul className="grid gap-2 text-sm leading-snug text-foreground/85">
                                  {tier.bullets.map((line) => (
                                    <li key={line} className="flex items-start gap-2">
                                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sibling-primary)]" aria-hidden />
                                      {line}
                                    </li>
                                  ))}
                                </ul>
                                <span className="text-xs text-muted-foreground">{tier.note}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-3 text-sm text-muted-foreground">
                        Whichever plan you pick, you&apos;ll add a card at the end of signup.
                        A ₹1 card check is refunded right away; usage is only billed after your{' '}
                        {widgetPricing.freeAiEnquiries} free AI enquiries.
                      </div>
                      <p className="text-xs text-muted-foreground">
                        All prices in {widgetPricing.currency}.
                      </p>
                    </div>
                  ) : null}

                  {step === 'launch' ? (
                    <div className="grid gap-4">
                      <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] p-4">
                        <div className="text-sm font-semibold">Quick review</div>
                        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                          {review.map((row) => (
                            <div
                              key={row.k}
                              className="flex items-center justify-between gap-3 rounded-lg bg-background/40 px-3 py-2"
                            >
                              <div className="text-muted-foreground">{row.k}</div>
                              <div className="font-medium text-foreground truncate max-w-[60%] text-right">
                                {row.v}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] p-4 text-sm text-muted-foreground">
                        Next, you&apos;ll enter your card on our secure payment page (Razorpay).
                        It&apos;s saved for usage billing only: a{' '}
                        <span className="font-semibold text-foreground">₹1 card check, refunded right away</span>, and
                        nothing is billed until your first {widgetPricing.freeAiEnquiries} AI
                        enquiries are used.
                      </div>
                    </div>
                  ) : null}

                  {step === 'payment' ? (
                    <div className="grid gap-4">
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-3">
                        <svg
                          className="h-5 w-5 shrink-0"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                          aria-hidden
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                        <span>
                          Account created for{' '}
                          <span className="font-semibold">{email.trim()}</span>. One step left.
                        </span>
                      </div>

                      <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] p-4">
                        <div className="text-sm font-semibold mb-3">
                          What you&apos;re activating
                        </div>
                        <ul className="grid gap-2 text-sm text-muted-foreground">
                          {[
                            selectedTier
                              ? `${selectedTier.name} plan (${selectedTier.price} ${selectedTier.priceUnit})`
                              : 'Your selected plan',
                            'Full GEO workspace for ' + (companyName.trim() || 'your company'),
                            'Auto-seed from your website',
                          ].map((item) => (
                            <li key={item} className="flex items-center gap-2">
                              <span className="h-1.5 w-1.5 rounded-full bg-[var(--sibling-primary)] shrink-0" />
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-3 text-sm text-muted-foreground">
                        Taking you to the secure card form… If nothing happens, use the button
                        below. You won&apos;t be charged today.
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={goBack}
                    // Disable back on payment step — account already exists
                    disabled={stepIndex === 0 || loading || step === 'payment'}
                    className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-hover)] px-4 py-3 text-sm font-semibold text-foreground disabled:opacity-40"
                  >
                    Back
                  </button>

                  <div className="flex flex-col sm:flex-row gap-3 sm:items-center w-30">
                    {step === 'account' ||
                    step === 'company' ||
                    step === 'site' ||
                    step === 'plan' ? (
                      <m.button
                        type="button"
                        onClick={handleContinue}
                        disabled={loading}
                        whileHover={{ scale: 1.02, y: -2 }}
                        whileTap={{ scale: 0.98 }}
                        transition={{ duration: 0.15 }}
                        className={AUTH_SUBMIT_GLASS_CLASS}
                      >
                        {loading && step === 'account' ? 'Checking…' : 'Next →'}
                      </m.button>
                    ) : step === 'launch' ? (
                      <m.button
                        type="button"
                        onClick={handleStartSetup}
                        disabled={loading}
                        whileHover={{ scale: 1.02, y: -2 }}
                        whileTap={{ scale: 0.98 }}
                        transition={{ duration: 0.15 }}
                        className={AUTH_SUBMIT_GLASS_CLASS}
                      >
                        {loading ? 'Opening secure checkout…' : 'Add card →'}
                      </m.button>
                    ) : (
                      // payment step
                      <m.button
                        type="button"
                        onClick={handleGoToPayment}
                        disabled={!checkoutUrl}
                        whileHover={{ scale: 1.02, y: -2 }}
                        whileTap={{ scale: 0.98 }}
                        transition={{ duration: 0.15 }}
                        className={AUTH_SUBMIT_GLASS_CLASS}
                      >
                        Save card →
                      </m.button>
                    )}
                    <Link
                      href="/landing"
                      className="text-center text-sm text-muted-foreground hover:underline lg:hidden"
                    >
                      Back to landing
                    </Link>
                  </div>
                </div>
              </div>

              <div className="mt-6 text-center text-xs text-muted-foreground">
                By continuing, you agree to the Terms & Privacy Policy (we'll keep it chill).
              </div>
            </div>
          </m.div>
        </div>
      </div>
    </LazyMotion>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
          Loading…
        </div>
      }
    >
      <RegisterPageContent />
    </Suspense>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label className="text-sm font-medium text-muted-foreground">{label}</label>
        {hint ? <span className="text-xs text-muted-foreground/80">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

function AestheticCard({
  title,
  body,
  tone,
  floatDelay,
  className,
}: {
  title: string;
  body: string;
  tone: 'green' | 'purple' | 'orange';
  floatDelay: number;
  className?: string;
}) {
  const toneClass =
    tone === 'green'
      ? 'from-[var(--alien-glow-green)]/18 via-[var(--alien-core-green)]/8 to-transparent'
      : tone === 'purple'
        ? 'from-violet-500/18 via-blue-500/10 to-transparent'
        : 'from-[var(--sibling-primary)]/18 via-amber-400/10 to-transparent';

  return (
    <m.div
      initial={{ opacity: 0, y: 18, filter: 'blur(10px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.75, ease: easeMist, delay: floatDelay }}
      animate={{ y: [0, -6, 0] }}
      className={`rounded-2xl border border-[var(--glass-border)] bg-gradient-to-br ${toneClass} p-4 backdrop-blur-[var(--glass-blur)] shadow-[var(--glass-shadow)] ${className ?? ''}`}
    >
      <div className="text-sm font-semibold text-foreground">{title}</div>
      <div className="mt-1 text-sm text-muted-foreground">{body}</div>
    </m.div>
  );
}