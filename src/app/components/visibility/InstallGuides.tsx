"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight, CodeXml, Copy, Download, Frame, Lightbulb, PanelsTopLeft, Plug, ShoppingBag, X, type LucideIcon } from "lucide-react";
import { btn } from "./ui";

/**
 * "Install" step of Widget setup: one card per platform, each opening a numbered, plain-language guide that
 * already contains the owner's own code and site key. Steps mirror what was tested on each platform.
 */

type Step = { title: string; body?: ReactNode; path?: string[]; code?: string; action?: ReactNode };
type Guide = { id: string; name: string; summary: string; minutes: number; icon: LucideIcon; steps: Step[]; tip?: ReactNode };

export function InstallGuides({ appUrl, siteKey, brand, domains, onShowDomains }: {
  appUrl: string; siteKey: string; brand: string; domains: string[]; onShowDomains: () => void;
}) {
  const [open, setOpen] = useState<Guide | null>(null);
  const src = `${appUrl}/widget/ask-ai.js`;
  const snippet = `<script src="${src}" data-site-key="${siteKey}" async></script>`;
  const anchored = `<div id="immortel-ask-ai"></div>\n<script src="${src}" data-site-key="${siteKey}" data-anchor="#immortel-ask-ai" async></script>`;
  const allowed = domains.length ? domains.join(", ") : "none yet";

  const allowStep = (example: string): Step => ({
    title: "Make sure your site's address is allowed",
    body: (
      <>
        The widget only works on addresses you allow. Allowed now: <b>{allowed}</b>. If your site is still on a free address like{" "}
        <code>{example}</code>, add that full address too.
      </>
    ),
    action: <button className={btn} onClick={() => { setOpen(null); onShowDomains(); }}>Go to allowed domains</button>,
  });
  const checkStep = (where: string): Step => ({
    title: "Check that it works",
    body: <>Open {where} and scroll to the bottom. You should see <b>“Ask AI about {brand}”</b> with your questions. It can take a minute after publishing.</>,
  });

  const guides: Guide[] = [
    {
      id: "html", name: "Any website", summary: "Paste one line of code into your site", minutes: 2, icon: CodeXml,
      steps: [
        { title: "Copy your code", body: "This line is unique to your site — it already includes your site key.", code: snippet },
        { title: "Paste it into every page", body: <>Open your site&apos;s HTML and paste the code just above <code>&lt;/body&gt;</code>. If your pages share a footer file or template, paste it there once.</> },
        { title: "Publish your site", body: "Upload or deploy the change as you normally would." },
        allowStep("your-site.netlify.app"),
        checkStep("your live site"),
      ],
      tip: <>Want it in a specific spot? Use this version and paste it exactly where the widget should appear:<CodeBlock code={anchored} /></>,
    },
    {
      id: "wordpress", name: "WordPress", summary: "Install our plugin and paste your site key", minutes: 3, icon: Plug,
      steps: [
        { title: "Download the plugin", body: "You'll get a file called immortel-ask-ai.zip. Don't unzip it.", action: <a className={btn} href="/api/public/wordpress-plugin"><Download className="h-4 w-4" /> Download plugin</a> },
        { title: "Upload it to WordPress", path: ["Plugins", "Add New Plugin", "Upload Plugin"], body: "Choose the zip file, click Install Now, then Activate." },
        { title: "Paste your site key", path: ["Settings", "Immortel Ask AI"], body: "Paste this key into “Site key” and click Save Changes.", code: siteKey },
        allowStep("your-site.wpcomstaging.com"),
        checkStep("any page of your site"),
      ],
      tip: <>To place the widget somewhere specific, add the shortcode <code>[immortel_ask_ai]</code> to a page or footer template. On WordPress.com, uploading plugins needs a plan that allows plugins.</>,
    },
    {
      id: "framer", name: "Framer", summary: "Add a script in Site settings", minutes: 2, icon: Frame,
      steps: [
        { title: "Copy your code", code: snippet },
        { title: "Open the code settings", path: ["Site settings", "Code", "Add script"] },
        { title: "Fill in the form", body: <>Name: <b>Immortel Ask AI</b> · Placement: <b>End of &lt;body&gt;</b> · Page: <b>All pages</b> · Run: <b>Once</b>. Paste the code into the Code box and click <b>Add</b>.</> },
        { title: "Publish", body: "Click Publish in the top-right corner. Scripts don't run inside the Framer editor — only on the published site." },
        allowStep("your-site.framer.app"),
        checkStep("your published site"),
      ],
    },
    {
      id: "webflow", name: "Webflow", summary: "Add a Code Embed to your footer", minutes: 3, icon: PanelsTopLeft,
      steps: [
        { title: "Copy your code", code: anchored },
        { title: "Add a Code Embed", path: ["Designer", "Add panel (A)", "Code Embed"], body: "Drag the Code Embed element to the bottom of the page, below your footer." },
        { title: "Paste and save", body: "Paste the code into the embed and click Save & Close." },
        { title: "Publish", body: "Click Publish. The widget doesn't show inside the Designer — only on the published site." },
        allowStep("your-site.webflow.io"),
        checkStep("your published site"),
      ],
      tip: <>Put the Code Embed inside your footer component so it shows on every page. On a paid site plan you can instead paste the first code line into Site settings → Custom code → Footer code.</>,
    },
    {
      id: "shopify", name: "Shopify", summary: "Add a section to your store footer", minutes: 3, icon: ShoppingBag,
      steps: [
        { title: "Copy your code", code: anchored },
        { title: "Open the theme editor", path: ["Online Store", "Themes", "Customize"] },
        { title: "Add a Custom Liquid section", path: ["Footer", "Add section", "Custom Liquid"], body: "Use the Footer group in the left sidebar so it appears on every page. No “Custom Liquid” option? Your theme is older — see the box below." },
        { title: "Paste and save", body: "Paste the code into the Liquid box and click Save." },
        allowStep("your-store.myshopify.com"),
        checkStep("your store (enter the store password if it's still password-protected)"),
      ],
      tip: (
        <>
          <b className="text-foreground">Older theme (e.g. Debut)?</b> Go to <b>Online Store → Themes → ⋯ → Edit code</b>, open{" "}
          <code>sections/footer.liquid</code>, paste the code on the line just above <code>&lt;/footer&gt;</code> (above the <code>{"{% schema %}"}</code> part) and click Save.
        </>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <div>
        <p className="font-medium">Where is your website built?</p>
        <p className="text-xs text-muted-foreground">Pick your platform for a step-by-step guide. Your code and site key are already filled in.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="install-cards">
        {guides.map((g) => (
          <li key={g.id}>
            <button
              type="button"
              onClick={() => setOpen(g)}
              className="group flex w-full items-center gap-4 rounded-xl border border-[var(--glass-border)] bg-background/60 px-4 py-4 text-left transition hover:border-primary/50 hover:bg-[var(--glass-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <span className="grid h-11 w-11 flex-none place-items-center rounded-lg border border-[var(--glass-border)] bg-[var(--glass)]"><g.icon className="h-5 w-5" strokeWidth={1.75} /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-foreground">{g.name}</span>
                <span className="block text-xs text-muted-foreground">{g.summary}</span>
                <span className="mt-1 block text-[11px] text-muted-foreground">{g.steps.length} steps · about {g.minutes} min</span>
              </span>
              <ChevronRight className="h-4 w-4 flex-none text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground" />
            </button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">Just need the code? <CopyButton text={snippet} label="Copy code" small /></p>
      {open ? <GuideModal guide={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function GuideModal({ guide, onClose }: { guide: Guide; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = overflow; };
  }, [onClose]);
  const Icon = guide.icon;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog" aria-modal="true" aria-labelledby="install-guide-title" data-testid="install-guide"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[var(--glass-border)] bg-[var(--popover)] text-[var(--popover-foreground,inherit)] shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center gap-3 border-b border-[var(--glass-border)] px-5 py-4">
          <span className="grid h-10 w-10 flex-none place-items-center rounded-lg border border-[var(--glass-border)] bg-[var(--glass)]"><Icon className="h-5 w-5" strokeWidth={1.75} /></span>
          <div className="min-w-0 flex-1">
            <h3 id="install-guide-title" className="text-base font-semibold text-foreground">Add Ask AI to {guide.name}</h3>
            <p className="text-xs text-muted-foreground">{guide.steps.length} steps · about {guide.minutes} minutes</p>
          </div>
          <button ref={closeRef} onClick={onClose} className="rounded-md p-1.5 text-muted-foreground hover:bg-foreground/5 hover:text-foreground" aria-label="Close guide"><X className="h-5 w-5" /></button>
        </header>

        <div className="flex-1 overflow-y-auto">
        <ol className="px-5 py-5">
          {guide.steps.map((s, i) => (
            <li key={i} className="relative flex gap-4 pb-6 last:pb-0">
              {i < guide.steps.length - 1 ? <span aria-hidden className="absolute left-[15px] top-9 bottom-1 w-px bg-[var(--glass-border)]" /> : null}
              <span className="relative z-[1] grid h-8 w-8 flex-none place-items-center rounded-full border border-[var(--glass-border)] bg-[var(--popover)] text-sm font-semibold text-foreground">{i + 1}</span>
              <div className="min-w-0 flex-1 pt-1 text-sm">
                <p className="font-semibold text-foreground">{s.title}</p>
                {s.path ? (
                  <p className="mt-1.5 flex flex-wrap items-center gap-1 text-xs">
                    {s.path.map((p, j) => (
                      <span key={j} className="flex items-center gap-1">
                        {j ? <ChevronRight className="h-3 w-3 text-muted-foreground" /> : null}
                        <span className="rounded-md border border-[var(--glass-border)] bg-[var(--glass)] px-2 py-0.5 font-medium text-foreground">{p}</span>
                      </span>
                    ))}
                  </p>
                ) : null}
                {s.body ? <p className="mt-1.5 leading-relaxed text-muted-foreground [&_code]:rounded [&_code]:bg-background/70 [&_code]:px-1 [&_code]:text-foreground">{s.body}</p> : null}
                {s.code ? <CodeBlock code={s.code} /> : null}
                {s.action ? <div className="mt-2.5">{s.action}</div> : null}
              </div>
            </li>
          ))}
        </ol>

        {guide.tip ? (
          <div className="mx-5 mb-5 flex gap-2.5 rounded-lg border border-[var(--glass-border)] bg-[var(--glass)] p-3 text-xs leading-relaxed text-muted-foreground [&_code]:rounded [&_code]:bg-background/70 [&_code]:px-1 [&_code]:text-foreground">
            <Lightbulb className="mt-0.5 h-4 w-4 flex-none" />
            <div className="min-w-0 flex-1">{guide.tip}</div>
          </div>
        ) : null}
        </div>
        <footer className="flex justify-end border-t border-[var(--glass-border)] px-5 py-3">
          <button className={btn} onClick={onClose}>Done</button>
        </footer>
      </div>
    </div>
  );
}

function CodeBlock({ code }: { code: string }) {
  return (
    <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[var(--glass-border)] bg-background/70 p-2.5">
      <pre className="min-w-0 flex-1 whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-foreground">{code}</pre>
      <CopyButton text={code} />
    </div>
  );
}

function CopyButton({ text, label = "Copy", small = false }: { text: string; label?: string; small?: boolean }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1600); } catch { /* clipboard blocked */ }
  }
  return (
    <button type="button" onClick={copy} className={small ? "inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-2" : `${btn} flex-none`} aria-live="polite">
      {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {done ? "Copied" : label}
    </button>
  );
}
