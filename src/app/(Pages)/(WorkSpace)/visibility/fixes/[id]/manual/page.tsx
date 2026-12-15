import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Page } from "@/app/components/visibility/ui";
import { ManualFix } from "@/app/components/visibility/fixes/ManualFix";

export const dynamic = "force-dynamic";

export default async function ManualFixPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const { id } = await params;
  return (
    <Page title="Write it yourself" subtitle="Your words, checked and ready for AI apps to quote.">
      <ManualFix id={id} />
    </Page>
  );
}
