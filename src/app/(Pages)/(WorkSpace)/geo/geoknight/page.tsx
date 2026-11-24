import { getSession } from "@/lib/auth";
import { loadGeoKnightTopicViews } from "@/lib/geo/geoknight/loadGeoKnightTopicViews";
import GeoKnightClient from "./client";
import { LegacyMethodBanner } from "@/app/components/visibility/LegacyMethodBanner";

export default async function GeoKnightPage() {
  const session = await getSession();
  const companyId = session?.companyId ?? null;

  if (!companyId) {
    return (
      <div className="max-w-5xl mx-auto min-h-[60vh] px-6 pb-6 pt-2">
        <div className="rounded-xl border border-dashed border-[var(--glass-border)] bg-[var(--glass)] p-6 text-sm text-muted-foreground">
          Sign in as a company user to view GeoKnight.
        </div>
      </div>
    );
  }

  const { companyName, topicViews, rivals } = await loadGeoKnightTopicViews(companyId);

  return (
    <>
      <LegacyMethodBanner />
      <GeoKnightClient topics={topicViews} companyName={companyName} rivals={rivals} />
    </>
  );
}
