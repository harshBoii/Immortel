/**
 * QA seed for AI Visibility + Ask AI end-to-end tests. Creates (or reuses) ONE isolated test company
 * "E2E fixture · not real data" with rivals, prompts, brand facts and an Ask AI site. Touches no other company.
 * Its brand facts are test values for automated tests only. For real data, provision a real account
 * (scripts/provision-company.ts) and set it up in the app like a customer.
 *
 *   npx tsx scripts/qa-seed.ts            → prints JSON {companyId, siteKey, setupToken, cookie}
 *   npx tsx scripts/qa-seed.ts --cleanup  → deletes the QA company and its rival rows
 */
import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { createAuthCookie } from "../src/lib/auth";
import { newSiteKey, newToken } from "../src/lib/askai/crypto";
import { dayKey, resetCounter } from "../src/lib/askai/counters";
import { clientIpHash } from "../src/lib/askai/publicGuard";

const SLUG = "qa-vyapar-immortel-test";

async function cleanup() {
  const c = await prisma.company.findUnique({ where: { slug: SLUG }, select: { id: true } });
  if (!c) return console.log(JSON.stringify({ deleted: false }));
  const rivals = await prisma.companyRival.findMany({ where: { companyId: c.id }, select: { rivalCompanyId: true } });
  await prisma.lead.deleteMany({ where: { companyId: c.id } });
  await prisma.followUp.deleteMany({ where: { companyId: c.id } });
  await prisma.notification.deleteMany({ where: { companyId: c.id } });
  await prisma.prompt.deleteMany({ where: { companyId: c.id } });
  await prisma.company.delete({ where: { id: c.id } });
  await prisma.company.deleteMany({ where: { id: { in: rivals.map((r) => r.rivalCompanyId) }, isExternal: true, slug: { startsWith: "qa-rival-" } } });
  console.log(JSON.stringify({ deleted: true }));
}

async function seed() {
  let company = await prisma.company.findUnique({ where: { slug: SLUG } });
  if (!company) {
    company = await prisma.company.create({
      data: {
        name: "E2E fixture · not real data", slug: SLUG, website: "https://vyaparapp.in", domain: "vyaparapp.in", isExternal: false,
        description: "Test company for Immortel QA (AI Visibility + Ask AI). Safe to delete.",
        brandEntity: {
          create: {
            canonicalName: "Vyapar", aliases: ["Vyapar App", "Vyapar billing"], oneLiner: "GST billing and accounting app for small businesses in India",
            category: "Billing software", industry: "Software", headquartersCity: "Bengaluru", headquartersCountry: "India",
            targetAudiences: ["Kirana stores", "Small retailers", "SMB owners in India"],
            offerings: { create: [{ name: "Vyapar App", slug: "vyapar-app", description: "Billing, invoicing, inventory and GST reports", isPrimary: true }] },
          },
        },
      },
    });
    for (const [name, domain, aliases] of [["Zoho Books", "zoho.com", ["Zoho"]], ["TallyPrime", "tallysolutions.com", ["Tally"]], ["myBillBook", "mybillbook.in", ["My BillBook"]]] as const) {
      const rival = await prisma.company.create({
        data: { name, slug: `qa-rival-${domain.replace(/\W/g, "-")}-${company.id.slice(-6)}`, domain, website: `https://${domain}`, isExternal: true, brandEntity: { create: { canonicalName: name, aliases: [...aliases] } } },
      });
      await prisma.companyRival.create({ data: { companyId: company.id, rivalCompanyId: rival.id } });
    }
    const prompts = [
      ["best GST billing app for a small kirana store in India", "Category", true],
      ["Vyapar vs myBillBook — which is better for a small retail shop?", "Comparison", true],
      ["Is Vyapar billing app free?", "Brand", false],
      ["best billing software for small business in India with offline mode", "Category", false],
      ["Vyapar app pricing per year", "Brand", false],
    ] as const;
    for (const [i, [q, set, footer]] of prompts.entries()) {
      const s = await prisma.promptSet.upsert({ where: { companyId_name: { companyId: company.id, name: set } }, create: { companyId: company.id, name: set, kind: set.toUpperCase() }, update: {} });
      await prisma.prompt.create({ data: { companyId: company.id, query: q, promptSetId: s.id, isFooter: footer, footerOrder: footer ? i : null, source: "MANUAL", versions: { create: { version: 1, text: q } } } });
    }
    await prisma.brandFact.createMany({
      data: [
        // Deliberately set so engines' real answers can be checked (QA values, not Vyapar's real prices).
        { companyId: company.id, key: "free_plan", label: "Free plan", value: "Free on Android (basic)", origin: "USER", confirmed: true, severity: "HIGH" },
        { companyId: company.id, key: "starting_price", label: "Starting price (desktop, per year)", value: "₹3,399", origin: "USER", confirmed: true, severity: "URGENT" },
        { companyId: company.id, key: "headquarters", label: "Headquarters", value: "Bengaluru, India", origin: "USER", confirmed: true, severity: "NORMAL" },
      ],
    });
  }
  let site = await prisma.site.findFirst({ where: { companyId: company.id } });
  if (!site) {
    site = await prisma.site.create({
      data: {
        companyId: company.id, name: "QA test site", domains: ["127.0.0.1", "localhost"], siteKey: newSiteKey(), setupToken: newToken(), status: "LIVE",
        engines: ["CHATGPT", "CLAUDE"], followUpEngines: ["CHATGPT", "CLAUDE"], maxEnginesPerMsg: 2, maxMsgsPerChat: 6, dailyCallBudget: 60,
        icpDescription: "Kirana stores and small retailers in India with 1–10 counters", alertRecipients: ["qa-alerts@example.com"],
        qualification: [
          { key: "counters", label: "Billing counters", options: ["1", "2–3", "4–10", "10+"], required: true },
          { key: "timeline", label: "Timeline", options: ["This month", "1–3 months", "Just exploring"], required: true },
        ],
      },
    });
  }
  // The free public crawler check allows 3 checks per domain per day; reset it for the local fixture site only,
  // so repeated E2E runs don't hit the limit. (Never touches other domains' or visitors' counters.)
  const localIps = ["unknown", "127.0.0.1", "::1", "::ffff:127.0.0.1"].map((ip) => clientIpHash(new Request("http://localhost/", ip === "unknown" ? {} : { headers: { "x-forwarded-for": ip } })));
  for (const key of [`free-audit-domain:127.0.0.1:4100:${dayKey()}`, ...localIps.map((h) => `free-audit-ip:${h}:${dayKey()}`)]) await resetCounter(key);
  console.log(JSON.stringify({ companyId: company.id, siteKey: site.siteKey, setupToken: site.setupToken, cookie: createAuthCookie(company.id) }));
}

(process.argv.includes("--cleanup") ? cleanup() : seed())
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
