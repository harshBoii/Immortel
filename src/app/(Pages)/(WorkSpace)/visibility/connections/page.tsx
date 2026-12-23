import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Page } from "@/app/components/visibility/ui";
import { ConnectionsClient } from "@/app/components/visibility/ConnectionsClient";

export default async function ConnectionsPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  return (
    <Page title="Connect your website" subtitle="Link your site so Floatic can publish the fixes you approve. Works with WordPress and Webflow. Framer and other sites get a copy-paste snippet.">
      <ConnectionsClient />
    </Page>
  );
}
