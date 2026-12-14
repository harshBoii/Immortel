import type { Metadata } from "next";
import FloaticLanding from "./FloaticLanding";
import "./floatic.css";

export const metadata: Metadata = {
  title: "Floatic — Small widget. Big conversations.",
  description:
    "Turn product curiosity into AI conversations with Floatic. Get a free widget and 50 free AI enquiries, then pay $0.10 per tracked query.",
  openGraph: {
    title: "Floatic — Open the conversation",
    description: "A free AI widget for your website. Start with 50 AI enquiries, pay as you go, or explore Enterprise AEO whitespace research.",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export default function FloaticPage() {
  return <FloaticLanding />;
}
