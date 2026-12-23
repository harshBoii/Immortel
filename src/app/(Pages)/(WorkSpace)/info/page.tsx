import { OverviewDashboard } from "@/app/components/home/OverviewDashboard";
import { getSetupSteps } from "@/app/components/visibility/SetupChecklist";
import { getSession } from "@/lib/auth";
import { getHomeOverviewStats } from "@/lib/home/getHomeOverviewStats";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function InfoPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");

  const [snapshot, steps] = await Promise.all([
    getHomeOverviewStats(session.companyId),
    getSetupSteps(session.companyId),
  ]);

  return <OverviewDashboard snapshot={snapshot} steps={steps} />;
}
