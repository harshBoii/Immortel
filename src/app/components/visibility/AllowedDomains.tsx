"use client";

import { useState } from "react";
import { Badge, btn, btnPrimary, inputStrong as input, utcStamp } from "./ui";
import { cleanDomains, platformOf, type BlockedOrigin } from "@/lib/askai/domains";

type Save = (data: Record<string, unknown>) => Promise<boolean>;

/**
 * The domains a site key works on, plus the domains the widget was blocked on. Covers the three real cases:
 * the brand's own domain (subdomains included), a free Framer/Webflow/… address used before the own domain is
 * connected, and a second brand domain or one that changed after onboarding.
 */
export function AllowedDomains({ domains, blocked, save, saving }: { domains: string[]; blocked: BlockedOrigin[]; save: Save; saving: boolean }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function add() {
    const r = cleanDomains([...domains, draft]);
    if ("error" in r) return setError(r.error);
    if (r.domains.length === domains.length) return setError("Already allowed (subdomains of an allowed domain are covered too)");
    setError(null);
    if (await save({ domains: r.domains })) setDraft("");
  }

  return (
    <div className="space-y-2 text-xs" data-testid="allowed-domains">
      <p className="font-medium">Allowed domains</p>
      <p className="text-muted-foreground">
        The widget only works on these domains and their subdomains (<code>acme.com</code> also covers <code>www.acme.com</code> and <code>blog.acme.com</code>). Add:
      </p>
      <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
        <li>your free Framer / Webflow address while you build or before connecting your domain — the full address, e.g. <code>your-site.framer.app</code> or <code>your-site.webflow.io</code></li>
        <li>a second brand domain, or your new domain if it changed since you signed up</li>
      </ul>

      <ul className="flex flex-wrap gap-2">
        {domains.length === 0 ? <li className="text-muted-foreground">No domains yet — the widget won&apos;t load anywhere.</li> : null}
        {domains.map((d) => {
          const platform = platformOf(d);
          return (
            <li key={d} className="flex items-center gap-1.5 rounded-full border border-foreground/45 bg-foreground/10 py-1 text-foreground pl-3 pr-1">
              <span>{d}</span>
              {platform ? <Badge strong tone="info">{platform} staging</Badge> : null}
              <button
                type="button"
                className="rounded-full px-1.5 text-foreground/80 hover:bg-foreground/15 hover:text-foreground disabled:opacity-50"
                aria-label={`Remove ${d}`}
                disabled={saving}
                onClick={() => save({ domains: domains.filter((x) => x !== d) })}
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>

      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input className={input} value={draft} onChange={(e) => { setDraft(e.target.value); setError(null); }} placeholder="your-site.framer.app or second-brand.com" aria-label="Add a domain" />
        <button className={btnPrimary} type="submit" disabled={saving || !draft.trim()}>Add</button>
      </form>
      {error ? <p className="text-red-500" role="alert" data-testid="domain-error">{error}</p> : null}

      {blocked.length ? (
        <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3" data-testid="blocked-origins">
          <p className="font-medium">The widget was blocked on {blocked.length === 1 ? "a domain" : "domains"} not on this list</p>
          {blocked.map((b) => (
            <div key={b.host} className="flex flex-wrap items-center gap-2">
              <code className="rounded bg-foreground/15 px-1 text-foreground">{b.host}</code>
              {platformOf(b.host) ? <Badge strong tone="info">{platformOf(b.host)} staging</Badge> : null}
              <span className="text-muted-foreground">
                {b.count} time{b.count === 1 ? "" : "s"} · last {utcStamp(b.lastAt)}
                {b.url ? <> · <a className="underline" href={b.url} target="_blank" rel="noreferrer">page</a></> : null}
              </span>
              <span className="ml-auto flex gap-2">
                <button className={btnPrimary} disabled={saving} onClick={() => save({ allow: b.host })}>Allow</button>
                <button className={btn} disabled={saving} onClick={() => save({ dismissBlocked: b.host })}>Not mine</button>
              </span>
            </div>
          ))}
          <p className="text-muted-foreground">Only allow domains you control — anyone can copy your snippet, and allowed sites use your AI budget.</p>
        </div>
      ) : null}
    </div>
  );
}
