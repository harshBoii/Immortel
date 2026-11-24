import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";

const SITE = "http://127.0.0.1:4100/";
const SITE_KEY = process.env.QA_SITE_KEY!;

async function openPanel(page: Page) {
  await page.goto(SITE);
  const pill = page.getByTestId("question-pill").first();
  await expect(pill).toBeVisible();
  await pill.click();
  await expect(pill).toHaveAttribute("aria-pressed", "true");
  const panel = page.getByTestId("ask-ai-panel");
  await expect(panel).toHaveClass(/open/);
  await expect(page.getByTestId("answer-card").first()).toBeVisible();
  await page.waitForTimeout(700); // expand transition + scroll into view settle
  return panel;
}

async function latestSession() {
  const site = await prisma.site.findUniqueOrThrow({ where: { siteKey: SITE_KEY } });
  return prisma.askAiSession.findFirstOrThrow({ where: { siteId: site.id }, orderBy: { startedAt: "desc" }, include: { messages: true, forms: true } });
}

test.afterAll(async () => { await prisma.$disconnect(); });

test("footer row loads with zero layout shift on the host page", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as Array<PerformanceEntry & { value: number; hadRecentInput: boolean }>) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(SITE);
  const before = await page.locator("#sentinel").boundingBox();
  await expect(page.locator("[data-immortel-ask-ai] .card")).toContainText("Ask AI about Vyapar");
  await expect(page.locator("[data-immortel-ask-ai] .sub")).toContainText("official APIs");
  await expect(page.getByTestId("question-pill")).toHaveCount(2);
  const after = await page.locator("#sentinel").boundingBox();
  expect(after?.y).toBe(before?.y);
  const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  expect(cls).toBeLessThan(0.001);
});

test("picking a question shows real engine answers, unedited, with honest labels", async ({ page }) => {
  await openPanel(page);
  const cards = page.getByTestId("answer-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toBeVisible();
  await expect(cards.nth(1)).toBeHidden();
  await expect(cards.nth(0)).toContainText(/Named in \d+ of \d+ runs/);
  await expect(page.locator(".status")).toContainText("not a live view of the apps");
  await expect(cards.nth(0).getByRole("link", { name: /Open in/ })).toHaveAttribute("href", /chatgpt\.com|claude\.ai/);
  // Markdown is rendered (no raw ** in the answer) and tabs switch engines.
  expect(await cards.nth(0).locator(".ans").innerText()).not.toContain("**");
  await page.getByTestId("tab-CLAUDE").click();
  await expect(cards.nth(1)).toBeVisible();
  await expect(cards.nth(0)).toBeHidden();
  // The expanded card stays small–medium.
  const box = (await page.locator("[data-immortel-ask-ai] .ia-box").boundingBox())!;
  expect(box.height).toBeLessThanOrEqual(540);
  // Collapse with the X; the pill is released.
  await page.getByTestId("collapse").click();
  await expect(page.getByTestId("ask-ai-panel")).not.toHaveClass(/open/);
  await expect(page.getByTestId("question-pill").first()).toHaveAttribute("aria-pressed", "false");
});

test("form steps grow out of the composer seamlessly, keep the draft, and land as a receipt", async ({ page }) => {
  await openPanel(page);
  const composer = page.getByTestId("composer");
  await composer.fill("half-typed draft that must survive");
  const dock = page.getByTestId("dock");
  const h0 = (await dock.boundingBox())!.height;
  // Record long tasks + dock height during the transition.
  await page.evaluate(() => {
    (window as unknown as { __long: number[] }).__long = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window as unknown as { __long: number[] }).__long.push(e.duration))).observe({ type: "longtask", buffered: false });
  });
  // Position in the document (not the viewport): the host layout must not shift, even if the page scrolls.
  const hostBefore = await page.evaluate(() => document.getElementById("sentinel")!.getBoundingClientRect().top + window.scrollY);
  const t0 = Date.now();
  await page.getByTestId("cta-pricing").click();
  const card = page.getByTestId("form-card");
  await expect(card).toBeVisible();
  await expect(page.getByTestId("form-step-0")).toBeVisible();
  // The dock animates its height (CSS transition 220 ms) instead of jumping.
  expect(await dock.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0.22s");
  await page.waitForTimeout(300);
  const h1 = (await dock.boundingBox())!.height;
  expect(h1).toBeGreaterThan(h0 + 40);
  expect(Date.now() - t0).toBeLessThan(2000);
  // Focus lands on the first empty field.
  await expect(card.locator("[data-field=counters]").first()).toBeFocused();
  // Chips, then Next → step 2 slides in inside the same card.
  await card.getByRole("radio", { name: "2–3" }).click();
  await card.getByRole("radio", { name: "This month" }).click();
  await page.getByTestId("form-next").click();
  await expect(page.getByTestId("form-step-1")).toBeVisible();
  await expect(card).toContainText("never sent to AI engines");
  // Validation is inline and keeps values.
  await page.getByTestId("form-next").click();
  await expect(card).toContainText("Add a phone number or an email");
  await card.locator("input[data-field=name]").fill("QA Visitor");
  await card.locator("input[data-field=phone]").fill("98765 43210");
  await page.getByTestId("form-next").click();
  // Card collapses into a receipt; composer returns with the draft and focus.
  await expect(page.getByTestId("receipt")).toContainText("2–3");
  await expect(page.getByTestId("receipt")).toContainText("This month");
  await expect(page.getByTestId("receipt")).toContainText("••••");
  await expect(page.getByTestId("form-card")).toHaveCount(0);
  await expect(composer).toHaveValue("half-typed draft that must survive");
  await expect(composer).toBeFocused();
  // Host page never moved; no long tasks over 50 ms during the transitions.
  expect(await page.evaluate(() => document.getElementById("sentinel")!.getBoundingClientRect().top + window.scrollY)).toBe(hostBefore);
  const longs = await page.evaluate(() => (window as unknown as { __long: number[] }).__long);
  expect(longs.filter((d) => d > 50)).toEqual([]);
  // Server: contact went to a Lead (encrypted form submission), not into chat.
  const s = await latestSession();
  expect(s.leadId).toBeTruthy();
  const lead = await prisma.lead.findUniqueOrThrow({ where: { id: s.leadId! } });
  expect(lead.source).toBe("ask_ai_widget");
  expect(lead.phone).toBe("+919876543210");
  expect(s.forms.filter((f) => f.submittedAt).length).toBe(2);
  expect(s.forms.find((f) => f.step === 1)?.valuesEnc).not.toContain("98765");
  expect(s.messages.some((m) => m.role === "VISITOR" && m.text.includes("98765"))).toBe(false);
});

test("keyboard only: open a form, Esc returns to chat with focus in the composer", async ({ page }) => {
  await openPanel(page);
  await page.getByTestId("cta-contact").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("form-card")).toBeVisible();
  await expect(page.locator("input[data-field=name]")).toBeFocused();
  await page.keyboard.type("Keyboard User");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("form-card")).toHaveCount(0);
  await expect(page.getByTestId("composer")).toBeFocused();
  // Reopening keeps what was typed.
  await page.getByTestId("cta-contact").click();
  await expect(page.locator("input[data-field=name]")).toHaveValue("Keyboard User");
});

test("follow-ups go to the engines live, with personal data removed first", async ({ page }) => {
  await openPanel(page);
  await page.getByTestId("composer").fill("my email is qa.visitor@example.com — does Vyapar work offline?");
  await page.getByTestId("send").click();
  await expect(page.locator(".msg.n").filter({ hasText: "We removed your email" })).toBeVisible({ timeout: 60_000 });
  const replies = page.getByTestId("engine-reply");
  await expect(replies).toHaveCount(2);
  await expect(replies.nth(0)).toContainText("(API · live)");
  await expect(replies.nth(0).locator(".ans")).not.toBeEmpty({ timeout: 150_000 });
  await expect(replies.nth(1).locator(".ans")).not.toBeEmpty({ timeout: 150_000 });
  const s = await latestSession();
  const visitor = s.messages.filter((m) => m.role === "VISITOR" && !(m.meta as { initial?: boolean })?.initial);
  expect(visitor.length).toBeGreaterThan(0);
  expect(visitor.every((m) => !m.text.includes("qa.visitor@example.com"))).toBe(true);
  expect(visitor[0].redacted).toBe(true);
  const chats = await prisma.promptExecution.count({ where: { companyId: s.companyId, origin: "VISITOR_CHAT", executedAt: { gte: s.startedAt } } });
  expect(chats).toBe(2);
});

test("reduced motion: transitions become instant crossfades", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await openPanel(page);
  expect(await page.getByTestId("dock").evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0.001s");
  await ctx.close();
});

test("mobile: the card expands inline within the screen and the form card stays in view", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "en-IN",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" });
  const page = await ctx.newPage();
  await openPanel(page);
  const box = (await page.locator("[data-immortel-ask-ai] .ia-box").boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(390);
  expect(box.height).toBeLessThanOrEqual(844 * 0.75);
  await page.getByTestId("cta-contact").click();
  await expect(page.getByTestId("form-card")).toBeVisible();
  await expect(page.getByTestId("form-card")).toBeInViewport();
  await ctx.close();
});

test("opt-out stops saving and deletes what this chat stored", async ({ page }) => {
  await openPanel(page);
  await page.getByTestId("opt-out").click();
  await expect(page.locator(".msg.n").filter({ hasText: "Chat saving is off" })).toBeVisible();
  const s = await latestSession();
  expect(s.optedOut).toBe(true);
  expect(s.messages.length).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("immortel_optout"))).toBe("1");
  // Contact forms explain why they can't be used while saving is off.
  await page.getByTestId("cta-contact").click();
  await expect(page.locator(".msg.n").filter({ hasText: "Turn saving back on" })).toBeVisible();
});
