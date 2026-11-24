import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Page } from "@/app/components/visibility/ui";
import { SourcesClient } from "@/app/components/visibility/SourcesClient";

export default async function SourcesPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  return (
    <Page title="Sources & pitch list" subtitle="Which listicles, review sites, forums and directories the engines rely on for your prompts, and whether you're on them.">
      <SourcesClient />
    </Page>
  );
}
