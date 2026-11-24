import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Page } from "@/app/components/visibility/ui";
import { ConnectionsClient } from "@/app/components/visibility/ConnectionsClient";

export default async function ConnectionsPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  return (
    <Page title="Publishing connections" subtitle="Where approved fixes are published: WordPress first, then Webflow. Framer and other sites get a copy-paste snippet.">
      <ConnectionsClient />
    </Page>
  );
}
