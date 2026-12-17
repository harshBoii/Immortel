import type { Metadata } from "next";
import { COMPANY, LEGAL_LINKS } from "../floatic-company";
import { formatInr, widgetPricing } from "../floatic-lib";
import LegalPage, { type LegalSection } from "../LegalPage";
import "../floatic.css";

export const metadata: Metadata = {
  title: "Terms & Conditions · Floatic",
  description: "The terms for using Floatic, a product of Alphagen.",
};

const mail = <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>;
const queryPrice = formatInr(widgetPricing.trackedQueryPriceCents);

const sections: LegalSection[] = [
  {
    id: "agreement",
    title: "Agreement",
    body: <p>These terms are an agreement between you and {COMPANY.name}, {COMPANY.city}, {COMPANY.region}, {COMPANY.country}, which operates Floatic. By using the Floatic website, the AI presence checker, the Floatic app or the Ask AI widget, you agree to them. If you use Floatic for an organisation, you confirm you can accept these terms on its behalf.</p>,
  },
  {
    id: "the-service",
    title: "The service",
    body: <p>Floatic provides an Ask AI widget that you can add to your website, a free AI presence checker that suggests where to place it, and, on the Enterprise plan, AEO whitespace research. We may improve, change or discontinue features over time.</p>,
  },
  {
    id: "accounts",
    title: "Your account",
    body: <p>Keep your sign-in details secure and your account information accurate. You’re responsible for activity under your account and for the websites you add the widget to.</p>,
  },
  {
    id: "pricing",
    title: "Pricing and payment",
    body: <>
      <ul>
        <li>The widget is free to add.</li>
        <li>Your first {widgetPricing.freeAiEnquiries} AI enquiries are included at no cost.</li>
        <li>After that, tracked queries are charged at {queryPrice} each, in {widgetPricing.currency}.</li>
        <li>Enterprise research is scoped and priced separately, in writing.</li>
      </ul>
      <p>Applicable taxes are added where required. Payments are processed by our payment provider. We’ll give reasonable notice before changing prices, and changes won’t apply to usage that has already taken place.</p>
    </>,
  },
  {
    id: "free-checks",
    title: "Free AI presence checks",
    body: <p>The checker is free and limited to 3 checks a week per visitor. Its results are a directional assessment of public signals and live engine answers. They are not a guarantee of how AI engines will describe or rank you.</p>,
  },
  {
    id: "ai-answers",
    title: "AI-generated answers",
    body: <p>Answers in the widget come from third-party AI engines, such as ChatGPT and Claude, through their official APIs. AI answers can be incomplete or wrong. They are not professional advice, and you and your visitors should check important information. AEO research identifies opportunities, not guaranteed rankings.</p>,
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: <>
      <p>You agree not to:</p>
      <ul>
        <li>use Floatic for anything unlawful, misleading or harmful;</li>
        <li>add the widget to websites you don’t own or aren’t authorised to manage;</li>
        <li>try to break, overload, scrape or reverse engineer the service, or get around usage limits;</li>
        <li>use Floatic to collect personal data from visitors without a lawful basis.</li>
      </ul>
    </>,
  },
  {
    id: "your-content",
    title: "Your content and data",
    body: <p>You keep ownership of the content and website information you provide. You give us permission to use it only to run and improve Floatic for you, including showing your widget and sending questions to AI providers. How we handle personal data is explained in our <a href={LEGAL_LINKS.privacy}>Privacy Policy</a>.</p>,
  },
  {
    id: "our-property",
    title: "Our intellectual property",
    body: <p>Floatic, its software, design and brand belong to {COMPANY.name}. These terms give you a limited, non-exclusive, non-transferable right to use the service. They don’t transfer any ownership.</p>,
  },
  {
    id: "third-parties",
    title: "Third-party services",
    body: <p>Floatic relies on third parties, including AI providers, hosting and payment services, and works with platforms such as WordPress, Shopify, Webflow and Framer. We’re not responsible for their services, which are governed by their own terms.</p>,
  },
  {
    id: "disclaimers",
    title: "Disclaimers and liability",
    body: <>
      <p>Floatic is provided “as is” and “as available”. To the extent the law allows, we don’t promise that it will be uninterrupted or error-free, or that AI answers will be accurate.</p>
      <p>To the extent the law allows, {COMPANY.name} isn’t liable for indirect or consequential losses, such as lost profits or data. Our total liability for any claim is limited to the amount you paid us for Floatic in the 12 months before the claim.</p>
    </>,
  },
  {
    id: "termination",
    title: "Suspension and termination",
    body: <p>You can stop using Floatic and close your account at any time. We may suspend or close accounts that break these terms or put the service or others at risk. Charges for usage before termination remain payable.</p>,
  },
  {
    id: "law",
    title: "Governing law",
    body: <p>These terms are governed by the laws of India. The courts in {COMPANY.city}, {COMPANY.region}, have jurisdiction over any dispute arising from them.</p>,
  },
  {
    id: "changes",
    title: "Changes to these terms",
    body: <p>We may update these terms. We’ll change the date at the top, and for significant changes we’ll let account holders know before they take effect. If you keep using Floatic after that, the new terms apply.</p>,
  },
  {
    id: "contact",
    title: "Contact",
    body: <p>{COMPANY.name}, {COMPANY.city}, {COMPANY.region}, {COMPANY.country}<br />Email: {mail}<br />Phone: <a href={COMPANY.phoneHref}>{COMPANY.phoneDisplay}</a></p>,
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Legal / Terms"
      title="Terms & Conditions"
      intro={<p>These terms set out how you can use Floatic and what you can expect from us. Please read them together with our <a href={LEGAL_LINKS.privacy}>Privacy Policy</a>.</p>}
      sections={sections}
    />
  );
}
