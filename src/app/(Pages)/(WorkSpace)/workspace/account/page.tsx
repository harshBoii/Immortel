import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AccountSignIn } from "@/app/components/workspace/AccountSignIn";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  return <AccountSignIn />;
}
