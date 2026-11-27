import { after } from "next/server";
import { runSeedJob } from "@/lib/microservice/jobs/seed-job";

/** Fill the company profile (brand entity, offerings, branding) from its website via the Python seeder. */
export async function runAutoSeed(companyId: string): Promise<boolean> {
  try {
    await runSeedJob(companyId);
    console.log(`[geo/auto-seed] done for ${companyId}`);
    return true;
  } catch (err) {
    console.error(`[geo/auto-seed] failed for ${companyId}:`, err);
    return false;
  }
}

/**
 * Kick off auto-seed after the current response is sent (signup, payment webhook), so the user isn't kept
 * waiting on the website read. Calls the seeder directly — the previous HTTP self-call to /api/geo/auto-seed
 * sent no session cookie and was rejected as unauthenticated, so new accounts were never seeded.
 */
export async function triggerGeoAutoSeed(companyId: string): Promise<void> {
  try {
    after(() => runAutoSeed(companyId));
  } catch {
    // Outside a request (scripts): run now.
    await runAutoSeed(companyId);
  }
}
