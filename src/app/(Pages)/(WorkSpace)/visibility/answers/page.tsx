import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { answersMatrix } from "@/lib/visibility/queries";
import { WINDOW_DAYS } from "@/lib/visibility/metrics";
import { Card, Empty, LinkButton, Page } from "@/app/components/visibility/ui";
import { AnswersMatrix } from "@/app/components/visibility/AnswersMatrix";

export const dynamic = "force-dynamic";

export default async function AnswersPage() {
  const session = await getSession();
  if (!session?.companyId) redirect("/login");
  const m = await answersMatrix(session.companyId);
  return (
    <Page title="Mentions & citations" subtitle={`How ChatGPT, Claude and other AI engines answered your tracked prompts (not your Ask AI widget): every prompt × engine from scheduled runs in the last ${WINDOW_DAYS} days. Click a cell to see each answer, its sources and claims.`}>
      {!m.engines.length ? (
        <Empty title="No answers yet" action={<LinkButton href="/visibility" primary>Go to Overview → Run now</LinkButton>} />
      ) : (
        <Card>
          <AnswersMatrix engines={m.engines} rows={m.rows} />
          <p className="mt-3 text-[11px] text-muted-foreground">Cells show how many runs named {m.selfName} (e.g. 2/3), the best rank when listed, and average sources cited. Colour: green ≥ ⅔ named, amber some, red none. Answers via each engine&apos;s API; consumer apps can differ.</p>
        </Card>
      )}
    </Page>
  );
}
