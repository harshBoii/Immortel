import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { json, preflight, publicSite } from "@/lib/askai/site";
import { rateLimited, sessionForSite } from "@/lib/askai/publicGuard";
import { footerAnswers } from "@/lib/askai/answers";

export const OPTIONS = preflight;
export const maxDuration = 180;

export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const r = await publicSite(request, b.key);
  if (r.error) return r.error;
  const session = await sessionForSite(r.site.id, b.sessionId);
  if (!session) return json(request, { error: "Unknown session" }, { status: 404 });
  const limited = await rateLimited(request, "answers", session.visitorId, 20, 60);
  if (limited) return limited;
  try {
    const res = await footerAnswers(r.site, String(b.questionId));
    // Bookkeeping doesn't change the answer — do it after the response so the visitor isn't waiting on it.
    after(async () => {
      try {
        if (!session.optedOut) {
          const already = await prisma.askAiMessage.count({ where: { sessionId: session.id, role: "VISITOR" } });
          if (!already) {
            await prisma.askAiMessage.create({ data: { sessionId: session.id, role: "VISITOR", text: res.question, meta: { initial: true, engines: r.site.engines } } });
            const ok = res.cards.filter((c) => c.status === "OK");
            if (ok.length) {
              await prisma.askAiMessage.createMany({ data: ok.map((c) => ({ sessionId: session.id, role: "ENGINE" as const, engine: c.engine, text: c.text, executionId: c.executionId, meta: { initial: true, model: c.model, generatedAt: c.generatedAt, sources: c.sources } })) });
            }
          }
          if (!session.questionPromptId) await prisma.askAiSession.update({ where: { id: session.id }, data: { questionPromptId: String(b.questionId) } });
        }
        await prisma.visitorEvent.create({ data: { siteId: r.site.id, sessionId: session.id, visitorId: session.visitorId, type: "answer_view", data: { questionId: b.questionId } } });
      } catch (e) {
        console.error("[ask-ai] saving answer view failed", e);
      }
    });
    return json(request, res);
  } catch (e) {
    return json(request, { error: e instanceof Error ? e.message : "Failed" }, { status: 400 });
  }
}
