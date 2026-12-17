/**
 * The public plans: one source for the landing pricing cards and the onboarding plan
 * step, so the two can never drift apart. Client-safe (no server imports).
 *
 * Every tier starts on the FREE quota in the app. The tier choice is recorded on the
 * subscription's metadata; pay-as-you-go usage is charged later against the card the
 * customer saves at signup (a Razorpay recurring card token; the ₹1 check is refunded).
 */

export const widgetPricing = {
  /** Amounts are in paise (INR minor units). */
  widgetPriceCents: 0,
  freeAiEnquiries: 50,
  trackedQueryPriceCents: 1000,
  currency: "INR",
};

/** "₹10", "₹1,250", "₹8.50": whole rupees without decimals, Indian digit grouping. */
export function formatInr(paise: number): string {
  const rupees = paise / 100;
  return `₹${rupees.toLocaleString("en-IN", { maximumFractionDigits: Number.isInteger(rupees) ? 0 : 2, minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2 })}`;
}

export type SignupTierId = "free" | "payg" | "enterprise";

export type SignupTier = {
  id: SignupTierId;
  label: string;
  name: string;
  /** Big price line, e.g. "₹0" or "Let’s scope it". */
  price: string;
  priceUnit: string;
  /** True when `price` is words, not a number (styled smaller on the landing). */
  customPrice: boolean;
  description: string;
  bullets: string[];
  note: string;
  featured: boolean;
};

const queryPrice = formatInr(widgetPricing.trackedQueryPriceCents);
const free = widgetPricing.freeAiEnquiries;

export const SIGNUP_TIERS: SignupTier[] = [
  {
    id: "free",
    label: "YOUR STARTING POINT",
    name: "Free",
    price: formatInr(widgetPricing.widgetPriceCents),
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
    price: queryPrice,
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

/**
 * Plans offered inside the app (signup and Plan & usage). There is no separate Free plan:
 * everyone starts with the free AI enquiries and pays per tracked query after that, which is
 * exactly Pay as you go. The landing page still shows the free starting point as its own card.
 */
export const APP_TIERS: SignupTier[] = SIGNUP_TIERS.filter((t) => t.id !== "free");

/** Older workspaces recorded "free"; it is the same deal as Pay as you go. */
export function normalizeTier(id: SignupTierId): Exclude<SignupTierId, "free"> {
  return id === "free" ? "payg" : id;
}

export function isSignupTierId(value: unknown): value is SignupTierId {
  return value === "free" || value === "payg" || value === "enterprise";
}

export function getSignupTier(id: SignupTierId): SignupTier {
  return SIGNUP_TIERS.find((t) => t.id === id)!;
}
