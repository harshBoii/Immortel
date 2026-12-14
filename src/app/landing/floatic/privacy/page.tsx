import type { Metadata } from "next";
import { COMPANY, LEGAL_LINKS } from "../floatic-company";
import LegalPage, { type LegalSection } from "../LegalPage";
import "../floatic.css";

export const metadata: Metadata = {
  title: "Privacy Policy · Floatic",
  description: "How Floatic, a product of Alphagen, collects, uses and protects personal data.",
};

const mail = <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>;

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: <>
      <p>Floatic is a product of {COMPANY.name}, based in {COMPANY.city}, {COMPANY.region}, {COMPANY.country} (“we”, “us”). We decide how and why the personal data described here is processed.</p>
      <p>This policy covers the Floatic website, the free AI presence checker, the Floatic app, and the Ask AI widget that our customers add to their own websites.</p>
    </>,
  },
  {
    id: "what-we-collect",
    title: "What we collect",
    body: <>
      <h3>When you visit our website</h3>
      <ul>
        <li><strong>Anonymous visit counts.</strong> We count visits without cookies and without identifying you.</li>
        <li><strong>Optional action analytics.</strong> Only if you allow it in the privacy banner: clicks on our calls to action, completed checks and navigation choices. Your choice is stored in your browser’s local storage, and you can change it any time from “Cookie settings”.</li>
      </ul>
      <h3>When you use the AI presence checker</h3>
      <ul>
        <li>The product name and website you enter, and the result we produce. A website’s result is kept for 7 days so repeat checks are instant.</li>
        <li>Your IP address, stored only as a one-way hash, to apply the limit of 3 free checks a week. We don’t store the IP address itself.</li>
      </ul>
      <h3>When someone uses the Ask AI widget on a customer’s site</h3>
      <ul>
        <li>The questions asked and the answers shown.</li>
        <li>A random visitor ID kept in the browser’s local storage, so follow-up questions stay in one conversation. Visitors who opt out don’t get one.</li>
        <li>Chats aren’t saved for follow-up unless the visitor allows it.</li>
        <li>Contact details only if the visitor chooses to send them through a form in the widget, for example to talk to the site’s team.</li>
      </ul>
      <h3>When you create a Floatic account</h3>
      <ul>
        <li>Your name, email address and sign-in details, your workspace and website settings, and the content you add.</li>
        <li>Billing details, which are handled by our payment provider. We don’t store full card numbers.</li>
      </ul>
    </>,
  },
  {
    id: "how-we-use",
    title: "How we use it",
    body: <ul>
      <li>To run the service: answer questions in the widget, produce AI presence checks, and operate your account.</li>
      <li>To apply fair-use limits, such as the weekly limit on free checks.</li>
      <li>To bill for paid usage, such as tracked queries after your free AI enquiries.</li>
      <li>To improve Floatic, using anonymous counts and, where you allowed it, action analytics.</li>
      <li>To contact you about your account, security, or changes to these terms.</li>
    </ul>,
  },
  {
    id: "ai-providers",
    title: "AI providers",
    body: <>
      <p>To answer a question, we send it, with the relevant public information about the website, to the AI engines shown in the widget, such as OpenAI (ChatGPT) and Anthropic (Claude), through their official APIs. Their handling of that data is governed by their own terms and policies.</p>
      <p>Please don’t enter sensitive personal information into the widget or the checker.</p>
    </>,
  },
  {
    id: "sharing",
    title: "Who we share it with",
    body: <>
      <p>We don’t sell personal data. We share it only with:</p>
      <ul>
        <li>Service providers that help us run Floatic, such as cloud hosting, AI providers and our payment provider, under obligations to protect it.</li>
        <li>The website owner, for conversations and form submissions made through the widget on their site.</li>
        <li>Authorities, where the law requires it.</li>
      </ul>
    </>,
  },
  {
    id: "retention",
    title: "How long we keep it",
    body: <ul>
      <li>AI presence check results: 7 days.</li>
      <li>Hashed IP addresses for the weekly limit: only as long as needed to apply it.</li>
      <li>Account data: while your account is open, and afterwards only as long as the law requires.</li>
      <li>Saved widget conversations: until the visitor or the site owner deletes them.</li>
    </ul>,
  },
  {
    id: "your-rights",
    title: "Your rights",
    body: <>
      <p>Subject to applicable law, including India’s Digital Personal Data Protection Act, 2023, you can ask to access, correct or delete your personal data, and withdraw any consent you gave. Widget visitors can also use “Forget me” in the widget to delete their data.</p>
      <p>To make a request, email {mail}. We may need to confirm your identity first.</p>
    </>,
  },
  {
    id: "cookies",
    title: "Cookies and local storage",
    body: <p>Our website counts visits without cookies. We use your browser’s local storage to remember your privacy choice and, in the widget, the visitor ID and opt-out setting described above. You can clear local storage in your browser settings at any time.</p>,
  },
  {
    id: "security",
    title: "Security",
    body: <p>We use reasonable technical and organisational measures to protect personal data, such as encrypted connections and hashing of IP addresses. No system is perfectly secure, so we can’t guarantee absolute security.</p>,
  },
  {
    id: "children",
    title: "Children",
    body: <p>Floatic is not intended for children, and we don’t knowingly collect their personal data. If you believe a child has given us personal data, contact us and we’ll delete it.</p>,
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: <p>We may update this policy. We’ll change the date at the top, and for significant changes we’ll let account holders know. See also our <a href={LEGAL_LINKS.terms}>Terms &amp; Conditions</a>.</p>,
  },
  {
    id: "contact",
    title: "Contact",
    body: <p>{COMPANY.name}, {COMPANY.city}, {COMPANY.region}, {COMPANY.country}<br />Email: {mail}<br />Phone: <a href={COMPANY.phoneHref}>{COMPANY.phoneDisplay}</a></p>,
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal / Privacy"
      title="Privacy Policy"
      intro={<p>This policy explains what personal data Floatic collects, why, and the choices you have. In short: we count visits without cookies, keep analytics off until you allow them, and never sell your data.</p>}
      sections={sections}
    />
  );
}
