import type { Metadata } from "next";
import { FreeCrawlerCheck } from "./client";

export const metadata: Metadata = {
  title: "Free AI crawler check — can ChatGPT read your website?",
  description: "See what GPTBot, ClaudeBot and PerplexityBot can actually read on your site. Pages that only render with JavaScript look blank to AI crawlers.",
};

export default function Page() {
  return <FreeCrawlerCheck />;
}
