/**
 * Publishing approved fixes. WordPress first (REST + Floatic plugin); other targets record the
 * action. Every publish stores the previous revision so rollback is one action.
 */
import { prisma } from "@/lib/prisma";
import { getWpClient } from "@/lib/wordpress/client";
import { enginePost } from "@/lib/visibility/engineService";
import { brandKnowledge } from "@/lib/askai/knowledge";
import { minimalMarkdownToHtml } from "@/lib/markdown/minimalMarkdownToHtml";
import { stripMarkdown } from "@/lib/markdown/mini";
import { canTransition, type FixStatus } from "./priority";
import { slugify } from "@/lib/webflow/client";
import { getWebflow } from "@/lib/webflow/connection";

/** Publish where the company is connected: WordPress → Webflow (content) → manual copy-paste. */
export async function resolveTarget(companyId: string, type: string, preferred: string): Promise<string> {
  if (preferred === "PITCH_LIST" || preferred === "MANUAL") return preferred;
  const wp = await prisma.wordPressIntegration.findUnique({ where: { tenantId: companyId }, select: { status: true } });
  if (wp?.status === "active") return "WORDPRESS";
  if (type === "MISSING_CONTENT" && (await getWebflow(companyId))) return "WEBFLOW";
  return "MANUAL";
}

export async function transitionFix(fixId: string, companyId: string, to: FixStatus, actor: string, note?: string, diff?: unknown) {
  const fix = await prisma.fix.findFirst({ where: { id: fixId, companyId } });
  if (!fix) throw new Error("Fix not found");
  if (!canTransition(fix.status as FixStatus, to)) throw new Error(`Cannot move a fix from ${fix.status} to ${to}`);
  const updated = await prisma.fix.update({
    where: { id: fix.id },
    data: {
      status: to,
      ...(to === "APPROVED" && fix.status !== "PUBLISHED" ? { approvedBy: actor, approvedAt: new Date() } : {}),
      ...(to === "PUBLISHED" ? { publishedAt: new Date() } : {}),
    },
  });
  await prisma.fixEvent.create({ data: { fixId: fix.id, actor, fromStatus: fix.status, toStatus: to, note: note ?? null, diff: (diff ?? undefined) as object | undefined } });
  return updated;
}

/** Draft content for a "missing content" fix, grounded only in the brand's own knowledge. */
export async function draftContent(fixId: string, companyId: string) {
  const fix = await prisma.fix.findFirst({ where: { id: fixId, companyId } });
  if (!fix) throw new Error("Fix not found");
  const p = fix.payload as { query?: string; format?: string };
  if (!p.query) throw new Error("This fix has no question to answer");
  const k = await brandKnowledge(companyId);
  const res = await enginePost<{ answer: string; known: boolean }>("/chat/brand-answer", {
    brandName: k.brandName, knowledge: k.text, question: p.query, tone: "clear, factual, helpful",
  });
  const answer = res.known ? res.answer : "";
  const faqJsonLd = answer
    ? { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: p.query, acceptedAnswer: { "@type": "Answer", text: stripMarkdown(answer) } }] }
    : null;
  const draft = {
    title: p.query.length < 90 ? p.query.replace(/^\w/, (c) => c.toUpperCase()) : p.query.slice(0, 90),
    html: answer ? `<h2>${esc(p.query)}</h2>\n${minimalMarkdownToHtml(answer)}` : "",
    faqJsonLd,
    grounded: res.known,
    note: res.known ? "Drafted only from your Brand facts and site content. Review before approving." : "Not enough brand knowledge to answer this. Add facts or write the answer yourself.",
  };
  await prisma.fix.update({ where: { id: fix.id }, data: { payload: { ...(fix.payload as object), draft } } });
  await prisma.fixEvent.create({ data: { fixId: fix.id, actor: "system", fromStatus: fix.status, toStatus: fix.status, note: "Draft generated", diff: { draft } } });
  return draft;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function publishFix(fixId: string, companyId: string, actor: string) {
  const fix = await prisma.fix.findFirst({ where: { id: fixId, companyId } });
  if (!fix) throw new Error("Fix not found");
  if (fix.status !== "APPROVED" || !fix.approvedAt) throw new Error("A fix must be approved before it can be published");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- payload shape depends on the fix type
  const payload = fix.payload as Record<string, any>;
  let publishedRef: string | null = null;
  let previousRevisionRef: string | null = null;
  let note = "";
  const target = await resolveTarget(companyId, fix.type, fix.publishTarget);

  if (target === "WEBFLOW") {
    const wf = await getWebflow(companyId);
    const draft = payload.draft;
    if (!wf || !wf.conn.collectionId) throw new Error("Webflow isn't connected to a collection");
    if (!draft?.html) throw new Error("Generate and review a draft first");
    const item = await wf.client.createItem(wf.conn.collectionId, {
      name: draft.title, slug: `${slugify(draft.title)}-${Math.random().toString(36).slice(2, 6)}`, [wf.conn.bodyField]: draft.html,
    });
    await wf.client.publishItems(wf.conn.collectionId, [item.id]);
    publishedRef = `webflow:${wf.conn.collectionId}:${item.id}`;
    if (draft.faqJsonLd) note = "Published to Webflow. Add the FAQ JSON-LD from this fix to the collection template's custom code.";
  } else if (target === "MANUAL" && fix.publishTarget === "WORDPRESS") {
    const draft = payload.draft;
    publishedRef = "manual";
    note = draft?.html
      ? "No CMS connected: copy the HTML (and JSON-LD) from this fix into your site, then it's tracked as published."
      : "No CMS connected: apply this change on your site manually; it's now tracked as published.";
  } else if (target === "WORDPRESS") {
    const wp = await getWpClient(companyId);
    if (fix.type === "MISSING_CONTENT") {
      const draft = payload.draft;
      if (!draft?.html) throw new Error("Generate and review a draft first");
      const content = draft.html + (draft.faqJsonLd ? `\n<!-- floatic:faq -->` : "");
      const res = await wp.createPost({ title: draft.title, content, status: "publish" });
      publishedRef = `wp:post:${res.data.id}`;
      if (draft.faqJsonLd) {
        try {
          await wp.plugin("/schema", { method: "POST", body: JSON.stringify({ post_id: res.data.id, jsonld: draft.faqJsonLd }) });
        } catch (e) {
          note = `Post published; FAQ JSON-LD not attached (${String((e as Error).message)}). Install the Floatic plugin to add schema.`;
        }
      }
    } else if (fix.type === "WRONG_FACT_OWN") {
      const slug = fix.targetUrl ? new URL(fix.targetUrl).pathname.split("/").filter(Boolean).pop() ?? "" : "";
      const pages = slug ? (await wp.getPageBySlug(slug)).data : [];
      const page = pages[0];
      if (!page) throw new Error("Could not find the WordPress page for this URL");
      const before: string = page.content?.raw ?? page.content?.rendered ?? "";
      if (!payload.wrongValue || !before.includes(payload.wrongValue)) throw new Error("The wrong value was not found on the page; edit it manually");
      const after = before.split(payload.wrongValue).join(payload.trueValue);
      previousRevisionRef = JSON.stringify({ type: "page", id: page.id, content: before });
      await wp.updatePage(page.id, { content: after });
      publishedRef = `wp:page:${page.id}`;
    } else if (fix.type === "STRUCTURED_DATA" || fix.type === "ENTITY") {
      const body = fix.type === "ENTITY" ? { llms_txt: payload.llmsTxt ?? (await brandKnowledge(companyId)).llmsTxt } : { url: fix.targetUrl, jsonld: payload.jsonld };
      if (fix.type === "STRUCTURED_DATA" && !payload.jsonld) throw new Error("Add the JSON-LD for this fix before publishing");
      await wp.plugin(fix.type === "ENTITY" ? "/llms" : "/schema", { method: "POST", body: JSON.stringify(body) });
      publishedRef = `wp:plugin:${fix.type === "ENTITY" ? "llms" : "schema"}`;
    } else {
      throw new Error("This fix type can't be published to WordPress");
    }
  } else if (target === "PITCH_LIST") {
    const url = payload.normalizedUrl ?? payload.sourceUrl;
    if (url) {
      await prisma.companySource.updateMany({
        where: { companyId, normalizedUrl: url },
        data: { pitchStatus: fix.type === "WRONG_FACT_THIRD_PARTY" ? "correction_requested" : "contacted" },
      });
    }
    publishedRef = "pitch_list";
    note = "Marked on the pitch list. Outreach is done by your team; nothing was sent automatically.";
  } else {
    publishedRef = "manual";
    note = "Marked as done. This fix is applied by your team (instructions in the fix).";
  }

  await prisma.fix.update({ where: { id: fix.id }, data: { publishedRef, previousRevisionRef } });
  const updated = await transitionFix(fix.id, companyId, "PUBLISHED", actor, note || `Published (${publishedRef})`);
  await prisma.annotation.create({ data: { companyId, at: new Date(), kind: "FIX_PUBLISHED", label: fix.title.slice(0, 480), fixId: fix.id } });
  await transitionFix(fix.id, companyId, "MEASURING", "system", "Measuring linked prompts on the next runs");
  return { fix: updated, publishedRef, note };
}

export async function rollbackFix(fixId: string, companyId: string, actor: string) {
  const fix = await prisma.fix.findFirst({ where: { id: fixId, companyId } });
  if (!fix) throw new Error("Fix not found");
  if (!["PUBLISHED", "MEASURING", "VERIFIED", "INCONCLUSIVE", "NOT_VERIFIED"].includes(fix.status)) throw new Error("Only published fixes can be rolled back");
  if (fix.publishedRef?.startsWith("webflow:")) {
    const wf = await getWebflow(companyId);
    const [, collectionId, itemId] = fix.publishedRef.split(":");
    if (wf) await wf.client.unpublishItem(collectionId, itemId);
  }
  if (fix.publishedRef?.startsWith("wp:")) {
    const wp = await getWpClient(companyId);
    const [, kind, id] = fix.publishedRef.split(":");
    if (kind === "post") await wp.updatePost(id, { status: "draft" });
    if (kind === "page" && fix.previousRevisionRef) {
      const prev = JSON.parse(fix.previousRevisionRef) as { id: number; content: string };
      await wp.updatePage(prev.id, { content: prev.content });
    }
  }
  return transitionFix(fix.id, companyId, "APPROVED", actor, "Rolled back; previous version restored");
}
