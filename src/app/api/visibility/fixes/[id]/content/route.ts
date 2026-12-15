import { NextResponse } from "next/server";
import { companyOr401, bad, errorMessage } from "@/lib/visibility/apiAuth";
import { reviewManualArticle, writeAiArticle } from "@/lib/fixes/content";

export const maxDuration = 300;

/** Fix a missing answer: { mode: "ai" } writes it from Data Mine; { mode: "manual", text } reviews the owner's text. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const { id } = await params;
  const b = await request.json().catch(() => ({}));
  try {
    if (b.mode === "ai") return NextResponse.json({ article: await writeAiArticle(id, auth.companyId) });
    if (b.mode === "manual") return NextResponse.json({ article: await reviewManualArticle(id, auth.companyId, String(b.text ?? "")) });
    return bad("mode must be ai or manual");
  } catch (e) {
    return bad(errorMessage(e));
  }
}
