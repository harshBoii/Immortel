/**
 * Provision an internal / partner account without a coupon or payment (the "provisioned manually" path the
 * signup route refers to). Does exactly what signup does — company + "Website URL" data source — then runs the
 * same auto-seed (Python /company/seed) so the profile is filled from the website. The account gets the free
 * tier via activateFreePlan (the supported manual path). Everything after that
 * (competitors, facts from the website, prompts, crawler check, runs) is done in the app like any customer.
 *
 *   npx tsx scripts/provision-company.ts --name "Vyapar" --email owner@example.com --website https://vyaparapp.in
 *
 * Log in locally at /dev/login with that email (set a password later via the normal reset flow, if needed).
 */
import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { runAutoSeed } from "../src/lib/subscription/trigger-geo-auto-seed";
import { activateFreePlan } from "../src/lib/subscription/activate-free";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

async function main() {
  const name = arg("name")?.trim();
  const email = arg("email")?.trim().toLowerCase();
  const websiteRaw = arg("website")?.trim();
  if (!name || !email || !websiteRaw) throw new Error('Usage: --name "Brand" --email owner@example.com --website https://brand.com');
  const website = new URL(websiteRaw.startsWith("http") ? websiteRaw : `https://${websiteRaw}`).toString().replace(/\/$/, "");
  const domain = new URL(website).hostname.replace(/^www\./, "");

  let company = await prisma.company.findUnique({ where: { email } });
  if (!company) {
    const base = slugify(name) || `company-${Date.now()}`;
    let slug = base;
    for (let i = 1; await prisma.company.findUnique({ where: { slug }, select: { id: true } }); i++) slug = `${base}-${i}`;
    company = await prisma.company.create({
      data: {
        name, slug, domain, website, email, userName: email, isExternal: false,
        geoDataSources: { create: { sourceType: "URL", label: "Website URL", rawContent: website, isActive: true } },
      },
    });
    console.log(`Created ${name} (${company.id}), slug ${slug}`);
  } else {
    console.log(`Exists: ${company.name} (${company.id}) — re-running auto-seed`);
  }
  // Internal/partner accounts get the free tier (the supported manual path — see activate-free.ts).
  const sub = await prisma.subscription.findUnique({ where: { companyId: company.id }, select: { status: true, plan: true } });
  if (sub?.status !== "ACTIVE") {
    await activateFreePlan(company.id);
    console.log("Activated the FREE plan");
  } else {
    console.log(`Subscription already active (${sub.plan})`);
  }
  console.log(`Auto-seeding from ${website} …`);
  const ok = await runAutoSeed(company.id);
  const be = await prisma.brandEntity.findUnique({ where: { companyId: company.id }, include: { offerings: true } });
  console.log(JSON.stringify({ seeded: ok, companyId: company.id, brand: be?.canonicalName ?? null, oneLiner: be?.oneLiner ?? null, offerings: be?.offerings.map((o) => o.name) ?? [], login: `/dev/login → ${email}` }, null, 2));
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
