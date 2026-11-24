import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Page } from "@/app/components/visibility/ui";
import { PromptsClient } from "@/app/components/visibility/PromptsClient";
import { availableEngines } from "@/lib/visibility/engineService";
import { DEFAULT_SAMPLES } from "@/lib/visibility/runBatch";

export default async function PromptsPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const engines = await availableEngines();
  return (
    <Page title="Prompts" subtitle="The questions measured every week, grouped into sets. Footer questions also appear in the Ask AI widget.">
      <PromptsClient engines={Math.max(1, engines.length)} samples={DEFAULT_SAMPLES} />
    </Page>
  );
}
