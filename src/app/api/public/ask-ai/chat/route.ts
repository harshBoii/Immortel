import { corsHeaders, json, preflight, publicSite } from "@/lib/askai/site";
import { rateLimited, sessionForSite } from "@/lib/askai/publicGuard";
import { runChatTurn } from "@/lib/askai/chat";
import type { Engine } from "@/lib/visibility/metrics";

export const OPTIONS = preflight;
export const maxDuration = 300;

/** Visitor follow-up → engines (SSE). Personal data is stripped before anything reaches an engine. */
export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const r = await publicSite(request, b.key);
  if (r.error) return r.error;
  const session = await sessionForSite(r.site.id, b.sessionId);
  if (!session) return json(request, { error: "Unknown session" }, { status: 404 });
  const limited = await rateLimited(request, "chat", session.id, 6, 60);
  if (limited) return limited;
  const text = String(b.text ?? "").slice(0, 2000);
  const engines = (Array.isArray(b.engines) ? b.engines : []) as Engine[];
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      try {
        await runChatTurn(r.site, session, { text, engines }, send);
      } catch (e) {
        console.error("[ask-ai] chat turn failed", e);
        send("error", { message: "Something went wrong. Please try again." });
        send("done", {});
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { ...corsHeaders(request.headers.get("origin")), "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
  });
}
