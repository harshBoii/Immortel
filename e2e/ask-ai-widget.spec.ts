import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";

const SITE = "http://127.0.0.1:4100/";
const SITE_KEY = process.env.QA_SITE_KEY!;

async function openPanel(page: Page) {
  await page.goto(SITE);
  const select = page.locator("[data-immortel-ask-ai] select");
  await expect(select).toBeVisible();
  await select.selectOption({ index: 1 });
  const panel = page.getByTestId("ask-ai-panel");
  await expect(panel).toHaveClass(/open/);
  await expect(page.getByTestId("answer-card").first()).toContainText("(API)");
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
  await expect(page.locator("[data-immortel-ask-ai] .row")).toContainText("Ask AI about Vyapar");
  await expect(page.locator("[data-immortel-ask-ai] .note")).toContainText("official API");
  const after = await page.locator("#sentinel").boundingBox();
  expect(after?.y).toBe(before?.y);
  const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  expect(cls).toBeLessThan(0.001);
});

test("picking a question shows real engine answers, unedited, with honest labels", async ({ page }) => {
  await openPanel(page);
  const cards = page.getByTestId("answer-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText(/ChatGPT|Claude/);
  await expect(cards.nth(0)).toContainText(/Named in \d+ of \d+ runs/);
  await expect(page.locator(".status")).toContainText("not a live view of the apps");
  await expect(cards.nth(0).getByRole("link", { name: /Open in/ })).toHaveAttribute("href", /chatgpt\.com|claude\.ai/);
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
  const hostBefore = await page.locator("#sentinel").boundingBox();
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
  expect((await page.locator("#sentinel").boundingBox())?.y).toBe(hostBefore?.y);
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

test("mobile: panel is a full-width sheet and the form card stays in view", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await openPanel(page);
  const box = (await page.getByTestId("ask-ai-panel").boundingBox())!;
  expect(Math.round(box.width)).toBe(390);
  await page.getByTestId("cta-contact").click();
  await expect(page.getByTestId("form-card")).toBeVisible();
  // After the 220 ms dock transition the whole form card sits inside the screen.
  await expect.poll(async () => { const c = (await page.getByTestId("form-card").boundingBox())!; return c.y + c.height; }, { timeout: 3000 }).toBeLessThanOrEqual(844);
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
