// Testimonials shown on the pricing wall (and above the plain pricing grid on small screens).
//
// PLACEHOLDERS: the companies and people below are made up, as layout stand-ins until real
// client quotes are collected. Fake testimonials must not reach real visitors, so while
// TESTIMONIALS_ARE_PLACEHOLDERS is true they render in development only and are hidden in
// production builds. Replace the entries with real, approved quotes, then set the flag to false.

export const TESTIMONIALS_ARE_PLACEHOLDERS = true;

export type Testimonial = { quote: string; name: string; role: string; company: string; city: string };

export const TESTIMONIALS: Testimonial[] = [
  {
    quote: "Our visitors used to email us the same five questions. Now they ask the widget on the product page and get an answer with a source, while they’re still on the page.",
    name: "Priya Raman",
    role: "Founder",
    company: "Tanjore Threads Co.",
    city: "Chennai",
  },
  {
    quote: "Setup took one snippet on our Shopify theme. It picked up our fonts and colours, so it looks like we built it ourselves.",
    name: "Arjun Mehta",
    role: "Head of Growth",
    company: "Marina Byte Labs",
    city: "Bengaluru",
  },
  {
    quote: "The presence check told us to start in the footer while we fixed our product pages. That was honest advice, and it gave us a clear next step.",
    name: "Kavya Nair",
    role: "Marketing Lead",
    company: "Sahyadri Solar Works",
    city: "Pune",
  },
];

/** Whether the testimonials may be shown in this build. */
export const showTestimonials = !TESTIMONIALS_ARE_PLACEHOLDERS || process.env.NODE_ENV !== "production";
