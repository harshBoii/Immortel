import "dotenv/config";
import { expect, test } from "@playwright/test";
import { prisma } from "../src/lib/prisma";

const COOKIE = process.env.QA_COOKIE!;

test.beforeEach(async ({ context, baseURL }) => {
  const u = new URL(baseURL!);
  await context.addCookies([{ name: "auth", value: COOKIE, domain: u.hostname, path: "/", httpOnly: true, sameSite: "Lax" }]);
});
test.afterAll(async () => { await prisma.$disconnect(); });

test("overview shows real numbers with honest labels and ranges", async ({ page }) => {
  await page.goto("/visibility");
  await expect(page.getByRole("heading", { level: 1, name: "AI Visibility" })).toBeVisible();
  await expect(page.getByTestId("tile-mention")).toContainText("%");
  await expect(page.getByTestId("tile-mention")).toContainText(/n = \d+ answers/);
  await expect(page.getByTestId("tile-mention")).toContainText("via API");
  await expect(page.getByTestId("tile-mention")).toContainText(/range \d+–\d+%/);
  await expect(page.getByText("Mention rate by engine")).toBeVisible();
  await expect(page.getByText("Annotations show timing, not cause.")).toBeVisible();
  // Sidebar has the new sections.
  await expect(page.getByRole("link", { name: "Fix queue", exact: true })).toBeVisible();
  // Primary sections in the icon rail; Ask AI opens its own short list.
  for (const label of ["AI Visibility", "Ask AI", "Setup", "GEO"]) await expect(page.getByTitle(label, { exact: true })).toBeVisible();
  await page.getByTitle("Ask AI", { exact: true }).click();
  await expect(page).toHaveURL(/\/ask-ai\/conversations/);
  await expect(page.getByRole("link", { name: "Conversations", exact: true })).toBeVisible();
});

test("answers matrix opens the evidence drawer with real answers and sources", async ({ page }) => {
  await page.goto("/visibility/answers");
  const cell = page.getByTestId("matrix-cell").first();
  await expect(cell).toContainText(/\d+\/\d+ named/);
  await cell.click();
  const drawer = page.getByRole("dialog", { name: "Answer evidence" });
  await expect(drawer).toContainText("(API)");
  await expect(drawer.locator("ol li").first()).toBeVisible();
});

test("competitors: share of voice by engine with ranges", async ({ page }) => {
  await page.goto("/visibility/competitors");
  await expect(page.getByText("All engines").first()).toBeVisible();
  await expect(page.getByText("(you)").first()).toBeVisible();
  await expect(page.locator("text=/\\d+–\\d+%/").first()).toBeVisible();
});

test("fix queue: evidence, approve then publish (separate), then roll back", async ({ page }) => {
  await page.goto("/visibility/fixes");
  const row = page.getByTestId("fix-row").filter({ hasText: "draft" }).first();
  await expect(row).toBeVisible();
  await row.click();
  const detail = page.getByTestId("fix-detail");
  await expect(detail).toContainText("Evidence");
  await expect(detail).toContainText("Nothing is published without an approval");
  await expect(detail.getByTestId("publish")).toHaveCount(0);
  await detail.getByTestId("approve").click();
  await expect(detail).toContainText("approved");
  await detail.getByTestId("publish").click();
  await expect(detail).toContainText(/measuring/i);
  await detail.getByRole("button", { name: "Roll back" }).click();
  await expect(detail).toContainText("approved");
  await expect(detail.getByText(/History/)).toBeVisible();
});

test("sources & pitch list", async ({ page }) => {
  await page.goto("/visibility/sources");
  await expect(page.getByTestId("source-row").first()).toBeVisible();
  await page.getByTestId("tab-pitch").click();
  await expect(page.getByText("nothing is sent automatically")).toBeVisible();
});

test("accuracy lists wrong facts with likely origin", async ({ page }) => {
  await page.goto("/visibility/accuracy");
  await expect(page.getByTestId("accuracy-row").first()).toBeVisible();
  await expect(page.getByText(/unverifiable/i).first()).toBeVisible();
});

test("crawler check: client-rendered pricing page is blank to GPTBot", async ({ page }) => {
  await page.goto("/visibility/crawler");
  await page.getByLabel("Domain").fill("http://127.0.0.1:4100");
  await page.getByTestId("run-crawler").click();
  await expect(page.getByTestId("crawler-cell").first()).toBeVisible({ timeout: 180_000 });
  await page.getByTestId("crawler-cell").filter({ hasText: "robots" }).first().click();
  await expect(page.getByTestId("bot-view")).toContainText("Disallow: /");
  const pricingRow = page.locator("tr", { hasText: "/pricing" });
  await pricingRow.getByTestId("crawler-cell").first().click();
  await expect(page.getByTestId("bot-view")).toContainText("Only visible after JavaScript");
});

test("conversations dashboard and chat detail with summary", async ({ page }) => {
  await page.goto("/ask-ai/conversations");
  await expect(page.getByTestId("funnel")).toContainText("Footer views");
  const first = page.getByTestId("chat-row").first();
  await expect(first).toBeVisible();
  const chatWithLead = await prisma.askAiSession.findFirst({ where: { leadId: { not: null } }, orderBy: { startedAt: "desc" } });
  await page.goto(`/ask-ai/conversations/${chatWithLead!.id}`);
  await page.getByRole("button", { name: "Re-summarise" }).click();
  await expect(page.getByTestId("chat-summary")).not.toContainText("Summary is written after", { timeout: 90_000 });
  await expect(page.getByText(/because:/)).toBeVisible();
  await expect(page.getByText("Form submitted").first()).toBeVisible();
});

test("widget setup install guides include the site key", async ({ page }) => {
  await page.goto("/ask-ai/setup");
  const cards = page.getByTestId("install-cards");
  for (const name of ["Any website", "WordPress", "Framer", "Webflow", "Shopify"]) await expect(cards.getByText(name, { exact: true })).toBeVisible();
  await cards.getByText("Any website", { exact: true }).click();
  const guide = page.getByRole("dialog", { name: "Add Ask AI to Any website" });
  await expect(guide).toContainText(process.env.QA_SITE_KEY!);
  await page.keyboard.press("Escape");
  await expect(guide).toBeHidden();
});

test("methodology is generated from the engine config", async ({ page }) => {
  await page.goto("/visibility/methodology");
  await expect(page.getByText("gpt-5.4-mini")).toBeVisible();
  await expect(page.getByText("Range:")).toContainText("90% Wilson score interval");
});

test("free public crawler check works logged out", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${baseURL}/tools/ai-crawler-check`);
  await page.getByTestId("free-domain").fill("http://127.0.0.1:4100");
  await page.getByTestId("free-start").click();
  await expect(page.getByTestId("free-headline")).toBeVisible({ timeout: 180_000 });
  await expect(page.getByTestId("free-headline")).toContainText("GPTBot");
  await ctx.close();
});
