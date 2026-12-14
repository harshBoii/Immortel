// Company details shared by the landing footer and the legal pages, so they never drift apart.

import { Layers, Mail, MapPin, Phone } from "lucide-react";
import type { ReactNode } from "react";

export const COMPANY = {
  name: "Alphagen",
  product: "Floatic",
  city: "Chennai",
  region: "Tamil Nadu",
  country: "India",
  email: "immortelcredentials@gmail.com",
  phoneDisplay: "+91 90808 66203",
  phoneHref: "tel:+919080866203",
} as const;

export const LEGAL_LINKS = {
  terms: "/landing/floatic/terms",
  privacy: "/landing/floatic/privacy",
} as const;

export function FloaticWordmark() {
  return (
    <a className="wordmark" href="/landing/floatic" aria-label="Floatic home">
      <Layers aria-hidden="true" /><span>floatic<span className="wordmark-period">.</span></span>
    </a>
  );
}

/** Company, contact and legal columns. `extra` adds items to the legal column (e.g. cookie settings). */
export function CompanyDetails({ extra }: { extra?: ReactNode }) {
  return (
    <div className="company-details">
      <div className="company-col">
        <p className="company-label">Company</p>
        <p className="company-name">{COMPANY.product} is a product of {COMPANY.name}.</p>
        <p className="company-line"><MapPin aria-hidden="true" /> {COMPANY.city}, {COMPANY.region}, {COMPANY.country}</p>
      </div>
      <div className="company-col">
        <p className="company-label">Contact</p>
        <a className="company-line company-link" href={`mailto:${COMPANY.email}`}><Mail aria-hidden="true" /> {COMPANY.email}</a>
        <a className="company-line company-link" href={COMPANY.phoneHref}><Phone aria-hidden="true" /> {COMPANY.phoneDisplay}</a>
      </div>
      <div className="company-col">
        <p className="company-label">Legal</p>
        <a className="company-line company-link" href={LEGAL_LINKS.terms}>Terms &amp; Conditions</a>
        <a className="company-line company-link" href={LEGAL_LINKS.privacy}>Privacy Policy</a>
        {extra}
      </div>
    </div>
  );
}

export function Copyright() {
  return <span>© {new Date().getUTCFullYear()} {COMPANY.name}. All rights reserved.</span>;
}
