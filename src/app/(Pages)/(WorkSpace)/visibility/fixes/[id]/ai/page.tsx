import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Page } from "@/app/components/visibility/ui";
import { AiFix } from "@/app/components/visibility/fixes/AiFix";

export const dynamic = "force-dynamic";

export default async function AiFixPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const { id } = await params;
  return (
    <Page title="Let Floatic write it" subtitle="A full article from your Data Mine. You approve it before anything goes live.">
      <AiFix id={id} />
    </Page>
  );
}
