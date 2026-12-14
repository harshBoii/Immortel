=== Floatic Ask AI ===
Contributors: floatic
Tags: ai, chatgpt, aeo, geo, footer
Requires at least: 6.0
Tested up to: 6.7
Requires PHP: 7.4
Stable tag: 1.1.0
License: GPLv2 or later

Show real ChatGPT, Perplexity and Gemini answers about your brand in your footer, and let Floatic publish fixes (JSON-LD, llms.txt).

== Description ==
* "Ask AI about your brand" footer row: visitors pick a question and see real engine answers via official APIs, then keep chatting.
* REST endpoints (floatic/v1) so Floatic can add JSON-LD to pages and publish /llms.txt (requires an application password for an admin user).
* Logs visits from AI crawlers (GPTBot, ClaudeBot, PerplexityBot…) so the AI-crawler check reflects real bots.

== Installation ==
1. Upload and activate the plugin.
2. Settings → Floatic Ask AI → paste your site key from Floatic → Ask AI → Widget setup.
3. Optional: place [floatic_ask_ai] in your footer template part to choose the exact position.

== Changelog ==
= 1.1.0 =
* Renamed to Floatic Ask AI. Settings, the [immortel_ask_ai] shortcode and the immortel/v1 endpoints from earlier versions keep working.

= 1.0.1 =
* Fix: the default Floatic URL now points at the app the plugin was downloaded from.
