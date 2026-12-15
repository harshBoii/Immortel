import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Page } from "@/app/components/visibility/ui";
import { FixQueue } from "@/app/components/visibility/FixQueue";

export const dynamic = "force-dynamic";

export default async function FixesPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const { id } = await searchParams;
  return (
    <Page title="Fix queue" subtitle="Things that keep AI apps from recommending you, most important first. Pick one to see what's wrong and fix it. Nothing goes live without your approval.">
      <FixQueue initialId={id} />
    </Page>
  );
}
