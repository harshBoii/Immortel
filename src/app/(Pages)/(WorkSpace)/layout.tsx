import { redirect } from "next/navigation";
import WorkspaceShell from "../../components/common/WorkspaceShell";
import { getSession } from "@/lib/auth";
import { CARD_PAGE_PATH, needsCard } from "@/lib/subscription/incomplete-signup";

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // No way into the product until the card is saved: unfinished signups go to the card page.
  const session = await getSession();
  if (session?.companyId && (await needsCard(session.companyId))) {
    redirect(CARD_PAGE_PATH);
  }
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
