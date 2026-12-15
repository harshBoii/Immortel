/**
 * The public plans: one source for the landing pricing cards and the onboarding plan
 * step, so the two can never drift apart. Client-safe (no server imports).
 *
 * Every tier starts on the FREE quota in the app. The tier choice is recorded on the
 * subscription's metadata; pay-as-you-go usage is charged later against the card the
 * customer saves at signup (a Dodo on-demand mandate, $0 up front).
 */

export const widgetPricing = {
  widgetPriceCents: 0,
  freeAiEnquiries: 50,
  trackedQueryPriceCents: 10,
  currency: "USD",
};

export type SignupTierId = "free" | "payg" | "enterprise";

export type SignupTier = {
  id: SignupTierId;
  label: string;
  name: string;
  /** Big price line, e.g. "$0" or "Let’s scope it". */
  price: string;
  priceUnit: string;
  /** True when `price` is words, not a number (styled smaller on the landing). */
  customPrice: boolean;
  description: string;
  bullets: string[];
  note: string;
  featured: boolean;
};

const queryPrice = (widgetPricing.trackedQueryPriceCents / 100).toFixed(2);
const free = widgetPricing.freeAiEnquiries;

export const SIGNUP_TIERS: SignupTier[] = [
  {
    id: "free",
    label: "YOUR STARTING POINT",
    name: "Free",
    price: `$${widgetPricing.widgetPriceCents}`,
    priceUnit: "for the widget",
    customPrice: false,
    description: "A small addition to your site. A new way to ask.",
    bullets: [`${free} free AI enquiries`, "Your site’s colours and fonts", "Hero or footer placement"],
    note: `Your first ${free} enquiries are included.`,
    featured: false,
  },
  {
    id: "payg",
    label: "KEEP THE CONVERSATION GOING",
    name: "Pay as you go",
    price: `$${queryPrice}`,
    priceUnit: "per tracked query",
    customPrice: false,
    description: "When your free enquiries end, only your usage grows.",
    bullets: ["Widget stays free", "Usage-based query pricing", "Same widget, same site identity"],
    note: `Applies after the ${free} free AI enquiries.`,
    featured: true,
  },
  {
    id: "enterprise",
    label: "LOOK BEYOND THE CONVERSATION",
    name: "Enterprise",
    price: "Let’s scope it",
    priceUnit: "tailored pricing",
    customPrice: true,
    description: "A closer look at the questions your market isn’t answering.",
    bullets: ["AEO whitespace research", "Explore underserved topics and questions", "Research tailored to your product"],
    note: "A research-led plan with scope agreed separately.",
    featured: false,
  },
];

export function isSignupTierId(value: unknown): value is SignupTierId {
  return value === "free" || value === "payg" || value === "enterprise";
}

export function getSignupTier(id: SignupTierId): SignupTier {
  return SIGNUP_TIERS.find((t) => t.id === id)!;
}
