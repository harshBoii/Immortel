# AI Visibility + Ask AI — developer guide

Built from `Immortel_AEO_Plan.md` (v2). This covers what runs where, how to configure it, how to test it, and what is
still open.

## What runs where

| Piece | Where | Notes |
|---|---|---|
| Engine service (only code that calls ChatGPT / Perplexity / Gemini / Claude) | `ImmortelAI` → `agent/engines/*`, `engines.yaml` | FastAPI routes mounted in `main.py`; shared-secret auth |
| Dashboard, APIs, webhooks, crons, metrics | `Immortel` → `src/lib/{visibility,askai,fixes,sources,crawler,webflow}`, `src/app/api/*` | Next.js 16 |
| Ask AI widget | `src/widget/ask-ai/*` → `public/widget/ask-ai.js` (loader) + `ask-ai-panel.js` (panel) | `npm run build:askai` (size budget enforced) |
| WordPress plugin | `integrations/wordpress/immortel-ask-ai/` → built on download at `/api/public/wordpress-plugin` (default Immortel URL = this app) | footer, shortcode, JSON-LD, llms.txt, AI-bot visit log |
| Framer | `integrations/framer/AskAI.tsx` | code component (or the script snippet) |
| Webflow | `src/lib/webflow/*`, Visibility → Publishing connections | CMS item publish/rollback with a site token |

## Environment

Both services read the same secret to authenticate each other:

- `IMMORTEL_WEBHOOK_SECRET` (falls back to `AUTH_SECRET`) — **must be identical in both services**.

Immortel (Next.js):

- `ENGINE_SERVICE_URL` — engine service base URL (falls back to `MICROSERVICE_URL`).
- `APP_INTERNAL_URL` — public base URL the engine service uses for webhooks (falls back to `NEXT_PUBLIC_APP_URL`).
- Optional: `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (rate limits/budgets; otherwise Postgres `usage_counters`),
  `RESEND_API_KEY` + `EMAIL_FROM` (alerts/digests; otherwise emails are logged), `ASK_AI_SIGNING_SECRET` (encrypts visitor
  contact data; falls back to `AUTH_SECRET`), `VISIBILITY_MAX_CALLS_PER_BATCH` (default 600).

Engine service (Python):

- `OPENAI_API_KEY` (ChatGPT + analysis), `ANTHROPIC_API_KEY` or `CLAUDE_API_KEY`, `PERPLEXITY_API_KEY`, `GEMINI_API_KEY`.
  Engines without a key report `available: false` and are skipped.
- `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` for raw answers (optional).
- `pip install -r requirements.txt && python -m playwright install chromium` (the crawler renders pages).

Models, tools and prices live in `engines.yaml`. Bump `version` when a model changes.

## Deploy order

1. Deploy the engine service (`ImmortelAI`) with the new requirements and Chromium.
2. Run the Immortel migrations (`npx prisma migrate deploy`) — they are additive.
3. Deploy Immortel. Set the shared secret in both.
4. Schedule crons (QStash or Vercel Cron). Routes accept **GET or POST** and authenticate with either
   `Authorization: Bearer $CRON_SECRET` or a valid QStash signature (`QSTASH_CURRENT_SIGNING_KEY` / `QSTASH_NEXT_SIGNING_KEY`):
   - `GET /api/cron/visibility` — weekly. Only companies that opted in (ran AI Visibility once, or have an Ask AI site)
     are measured; legacy prompts of other companies are never run automatically.
   - `GET /api/cron/ask-ai` — every 15 minutes (chat summaries); `GET /api/cron/ask-ai?digest=1` — daily (digests).

## Setting up a company (real data)

Every value comes from the product's own flows: the Python service reads the website, the owner confirms.

1. **Account.** Signup (coupon or plan), or for internal/partner accounts
   `npx tsx scripts/provision-company.ts --name "Brand" --email owner@example.com --website https://brand.com`
   (same writes as signup + FREE plan via `activateFreePlan`). Locally, sign in at `/dev/login`.
2. **Profile.** Auto-seed runs after signup (`triggerGeoAutoSeed` → `runSeedJob` → Python `/company/seed`);
   Data Mine → Auto-fill re-runs it.
3. **Competitors.** Data Mine → add by website.
4. **Brand facts.** Visibility → Brand facts → *Read my website*: Python `/facts/from-website` finds the pricing /
   about / FAQ pages, renders them in Chromium (JS prices), and returns facts with the exact quote and page URL.
   Code verifies every quote is on the page and that the value's amounts and words come from the quote.
   Suggestions are unconfirmed until the owner confirms (or edits/dismisses) them. *Re-check past answers*
   re-runs claim checks on the last 28 days of answers after facts change.
5. **Prompts.** Prompts → *Suggest prompts* (Python `/prompts/suggest`, from profile + competitors) → pick.
6. **Crawler check**, then **Run now**. The AI Visibility overview shows a setup checklist until these are done.

The crawler is polite (2 workers, 0.3 s gap; GPTBot reads every page, other bots the first 3) and stops at the
first HTTP 429 / Cloudflare 1015: those checks are *inconclusive*, never "blocked", and produce no fixes. Crawler
fixes come from the newest conclusive audit; drafts whose evidence disappears are retired (and revived if it
returns). Junk URLs (xmlrpc, wp-*, feeds, archives) are skipped; pages blocked for browsers too aren't bot blocks.

## Testing

- Python: `cd ImmortelAI && .venv/bin/python -m pytest tests/` (no paid calls; crawler test uses local Chromium).
- TypeScript unit: `npm test` (Vitest: metrics/Wilson, scoring, forms, priority, verification, URL normalisation, Webflow).
- End to end (real engines; costs a few cents): start the engine service on :8000 and
  `ENGINE_SERVICE_URL=http://127.0.0.1:8000 APP_INTERNAL_URL=http://127.0.0.1:3000 npx next dev`, then
  `npx tsx scripts/qa-seed.ts` and export `QA_SITE_KEY` / `QA_COOKIE` from its output, then `npx playwright test`.
  The fixture "customer site" (`e2e/fixture-site.mjs`, :4100) embeds the widget and has a client-rendered pricing page,
  a robots.txt block and a 403 for ClaudeBot.
- Clean up QA data: `npx tsx scripts/qa-seed.ts --cleanup`. The E2E fixture account ("E2E fixture · not real
  data") uses test brand facts on purpose; never use it to look at real results.

## Known limits / open items

- Follow-up replies stream per engine (each engine's reply appears when complete), not token by token.
- Framer: no native CMS publishing yet (code component + snippet; fixes are given as copy-paste HTML/JSON-LD).
- Webflow publishing is implemented against the Data API v2 and unit-tested with mocks; not yet run against a live site.
- The WordPress plugin hasn't been run on a live WordPress install yet (no PHP in the build environment).
- Before launch: legal review of opt-out consent (DPDP / GDPR), provider terms for showing API answers and relaying
  visitor chats, DPAs, plan limits and pricing, Python hosting with SSE + Chromium.
