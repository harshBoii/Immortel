import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Page } from "@/app/components/visibility/ui";
import { FactsClient } from "@/app/components/visibility/FactsClient";

export default async function FactsPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  return (
    <Page title="Brand facts" subtitle="The ground truth engines are checked against: prices, plans, availability, features. Keep old values so outdated answers are caught.">
      <FactsClient />
    </Page>
  );
}
