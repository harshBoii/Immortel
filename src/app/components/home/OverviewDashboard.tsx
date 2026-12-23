import Link from "next/link";
import { Badge, Card, LinkButton, Page } from "@/app/components/visibility/ui";
import type { Step } from "@/app/components/visibility/SetupChecklist";
import type { HomeOverviewSnapshot } from "@/lib/home/getHomeOverviewStats";
import { MIN_N, THIN_N, WINDOW_DAYS } from "@/lib/visibility/metrics";

type Guide = { title: string; intro: string; items: Array<{ href: string; title: string; description: string }> };

/** Keep in step with the secondary nav in AppSidebar. */
const GUIDES: Guide[] = [
  {
    title: "AI Visibility",
    intro: "See how AI engines talk about you, and fix what holds you back.",
    items: [
      { href: "/", title: "Overview", description: "Your mention rate, share of voice and trend across engines." },
      { href: "/visibility/fixes", title: "Fix queue", description: "What keeps AI apps from recommending you, most important first. Write the fix yourself or let Floatic draft it. Nothing goes live without your approval." },
      { href: "/visibility/answers", title: "Mentions & citations", description: "Every tracked prompt by engine. Open a cell to read the answers, their sources and claims." },
      { href: "/visibility/competitors", title: "Competitors", description: "Share of voice and mention rate against your competitor list." },
      { href: "/visibility/sources", title: "Sources & pitch list", description: "The listicles, review sites, forums and directories engines rely on, and whether you're on them." },
      { href: "/visibility/accuracy", title: "Accuracy", description: "What engines get wrong about you, checked against your confirmed brand facts." },
      { href: "/visibility/crawler", title: "Crawler check", description: "What GPTBot, ClaudeBot and PerplexityBot can read on your site." },
      { href: "/visibility/prompts", title: "Prompts", description: "The buyer questions measured every week. Footer questions also appear in the Ask AI widget." },
      { href: "/visibility/reports", title: "Reports", description: "Export the same numbers and labels you see on the dashboard." },
    ],
  },
  {
    title: "Ask AI",
    intro: "A widget on your site where visitors ask AI engines about you.",
    items: [
      { href: "/ask-ai/conversations", title: "Conversations", description: "Every visitor chat, with a summary." },
      { href: "/ask-ai/leads", title: "Leads", description: "Visitors who shared their contact details. Export them as CSV." },
    ],
  },
  {
    title: "Setup",
    intro: "What Floatic knows about you, and where it publishes.",
    items: [
      { href: "/visibility/facts", title: "Brand facts", description: "Prices, plans, availability and features that answers are checked against." },
      { href: "/ask-ai/setup", title: "CMS widget setup", description: "Install the Ask AI widget, match your theme, and choose questions, engines and consent." },
      { href: "/visibility/connections", title: "Connect your website", description: "Publish approved fixes to WordPress or Webflow. Other sites get a copy-paste snippet." },
      { href: "/geo/data-mine", title: "Data Mine", description: "Your company profile and competitors, used when Floatic writes for you." },
    ],
  },
  {
    title: "Workspace",
    intro: "Billing, sign-in and connecting AI apps.",
    items: [
      { href: "/workspace/plan", title: "Plan & usage", description: "Your plan and what you've used." },
      { href: "/workspace/account", title: "Account & sign-in", description: "How you sign in to Floatic, and deleting your account." },
      { href: "/connection/mcp", title: "MCP", description: "Step-by-step guides to connect Floatic to ChatGPT, Perplexity and Claude." },
    ],
  },
];

const QUESTIONS: Array<{ q: string; a: string }> = [
  { q: "Why does it say “Not enough data yet”?", a: `Rates need at least ${MIN_N} answers. Between ${THIN_N} and ${MIN_N - 1} they are greyed out as thin data, and below ${THIN_N} no number is shown. Track more prompts or wait for the next run.` },
  { q: "Which answers count towards my numbers?", a: `Answers from scheduled runs in the last ${WINDOW_DAYS} days. Chats in your Ask AI widget are kept separate.` },
  { q: "Why might ChatGPT show me something different?", a: "Floatic asks each engine through its API. The consumer apps can answer differently, especially when you're signed in." },
];

export function OverviewDashboard({ snapshot, steps }: { snapshot: HomeOverviewSnapshot; steps: Step[] }) {
  const rows: Array<[string, string]> = [
    ["Company", snapshot.companyName],
    ["AI engines available", snapshot.engines.join(", ") || "—"],
    ["Active prompts", snapshot.activePrompts.toLocaleString("en-US")],
    ["Competitors", snapshot.competitors.toLocaleString("en-US")],
    ["Confirmed brand facts", snapshot.confirmedFacts.toLocaleString("en-US")],
    ["Open fixes", snapshot.openFixes.toLocaleString("en-US")],
    ["Last completed run", snapshot.lastMeasuredAt ? snapshot.lastMeasuredAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Not run yet"],
    ["Ask AI widget", snapshot.widgetStatus ? snapshot.widgetStatus.toLowerCase() : "Not set up"],
  ];

  return (
    <Page title="Info" subtitle="How Floatic works, and where to find everything." actions={<LinkButton href="/" primary>Open AI Visibility</LinkButton>}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Get started">
          <ol className="space-y-3">
            {steps.map((s, i) => (
              <li key={s.key} className="flex items-start gap-3">
                <span className="w-4 shrink-0 text-sm tabular-nums text-muted-foreground">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <Link href={s.href} className="text-sm font-medium text-foreground hover:underline">{s.title}</Link>
                  <p className="break-words text-xs text-muted-foreground">{s.key === "run" && !s.done ? "Press “Run now” on the Overview page to ask the engines your prompts." : s.detail}</p>
                </div>
                <Badge tone={s.done ? "good" : "neutral"}>{s.done ? "Done" : s.optional ? "Optional" : "To do"}</Badge>
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Your workspace">
          <dl className="divide-y divide-[var(--glass-border)] text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="min-w-0 break-words text-right font-medium text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      {GUIDES.map((g) => (
        <section key={g.title} className="mt-8">
          <h2 className="text-lg font-semibold text-foreground">{g.title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{g.intro}</p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map((it) => (
              <Link key={it.href} href={it.href} className="block rounded-xl border border-[var(--glass-border)] bg-[var(--glass)] p-4 transition-colors hover:bg-[var(--glass-hover)]">
                <p className="text-sm font-semibold text-foreground">{it.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{it.description}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-foreground">Common questions</h2>
        <dl className="mt-3 space-y-4">
          {QUESTIONS.map(({ q, a }) => (
            <div key={q}>
              <dt className="text-sm font-medium text-foreground">{q}</dt>
              <dd className="mt-1 max-w-3xl text-sm text-muted-foreground">{a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </Page>
  );
}
