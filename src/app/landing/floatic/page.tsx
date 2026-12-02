import type { Metadata } from "next";
import FloticLanding from "./FloticLanding";
import "./flotic.css";

export const metadata: Metadata = {
  title: "Flotic — The default footer for the AI era",
  description:
    "Turn the bottom of your website into the beginning of a conversation. Discover Flotic, the default footer for the AI era.",
  openGraph: {
    title: "Flotic — The default footer for the AI era",
    description: "Your website. Their questions. A new layer of answers with Flotic.",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export default function FloticPage() {
  return <FloticLanding />;
}
