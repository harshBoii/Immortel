// Shared layout for Floatic's legal pages (/landing/floatic/terms, /landing/floatic/privacy).

import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { COMPANY, CompanyDetails, Copyright, FloaticWordmark, LEGAL_LINKS } from "./floatic-company";

export const LEGAL_UPDATED = "14 December 2026";

export type LegalSection = { id: string; title: string; body: ReactNode };

export default function LegalPage({ eyebrow, title, intro, sections }: { eyebrow: string; title: string; intro: ReactNode; sections: LegalSection[] }) {
  return (
    <main className="floatic-page legal-page">
      <header className="site-header legal-header">
        <FloaticWordmark />
        <nav aria-label="Legal pages">
          <a href={LEGAL_LINKS.terms}>Terms</a>
          <a href={LEGAL_LINKS.privacy}>Privacy</a>
        </nav>
        <a className="fl-btn fl-btn-outline nav-cta" href="/landing/floatic"><ArrowLeft aria-hidden="true" /> Back to Floatic</a>
      </header>

      <article className="legal-body">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="legal-meta">Last updated {LEGAL_UPDATED} · {COMPANY.name}, {COMPANY.city}, {COMPANY.region}, {COMPANY.country}</p>
        <div className="legal-intro">{intro}</div>

        <nav className="legal-toc" aria-label="On this page">
          <p className="company-label">On this page</p>
          <ol>{sections.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>)}</ol>
        </nav>

        {sections.map((s, i) => (
          <section key={s.id} id={s.id} className="legal-section">
            <h2><span>{String(i + 1).padStart(2, "0")}</span>{s.title}</h2>
            {s.body}
          </section>
        ))}
      </article>

      <footer className="site-footer">
        <div className="footer-top"><FloaticWordmark /><p>Small widget. Big conversations.</p></div>
        <CompanyDetails />
        <div className="footer-bottom"><Copyright /></div>
      </footer>
    </main>
  );
}
