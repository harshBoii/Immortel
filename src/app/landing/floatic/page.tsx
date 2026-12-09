import type { Metadata } from "next";
import FloticLanding from "./FloticLanding";
import "./flotic.css";

export const metadata: Metadata = {
  title: "Flotic — Small widget. Big conversations.",
  description:
    "Turn product curiosity into AI conversations with Flotic. Get a free widget and 50 free AI enquiries, then pay $0.10 per tracked query.",
  openGraph: {
    title: "Flotic — Open the conversation",
    description: "A free AI widget for your website. Start with 50 AI enquiries, pay as you go, or explore Enterprise AEO whitespace research.",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export default function FloticPage() {
  return <FloticLanding />;
}
