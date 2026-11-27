import { Suspense } from "react";
import HqDashboardClient from "./HqDashboardClient";
import { PageSkeleton } from "@/app/components/common/Skeleton";

export default function HeadquartersPage() {
  return (
    <Suspense
      fallback={<PageSkeleton variant="overview" label="Loading headquarters" />}
    >
      <HqDashboardClient />
    </Suspense>
  );
}
