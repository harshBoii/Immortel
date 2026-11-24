import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";
import { parseCsv } from "@/lib/visibility/csv";

/** CSV import: columns prompt, set, footer (yes/no). Row-level errors are returned. */
export async function POST(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const text = await request.text();
  const rows = parseCsv(text);
  if (!rows.length) return bad("Empty CSV");
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const pi = header.indexOf("prompt");
  if (pi < 0) return bad('CSV needs a "prompt" column');
  const si = header.indexOf("set"), fi = header.indexOf("footer");
  const errors: Array<{ row: number; error: string }> = [];
  const existing = new Set((await prisma.prompt.findMany({ where: { companyId: auth.companyId }, select: { query: true } })).map((p) => p.query.toLowerCase()));
  let created = 0;
  for (let i = 1; i < rows.length && i <= 1000; i++) {
    const q = (rows[i][pi] ?? "").trim();
    if (q.length < 5) { errors.push({ row: i + 1, error: "Prompt is empty or shorter than 5 characters" }); continue; }
    if (q.length > 300) { errors.push({ row: i + 1, error: "Prompt is longer than 300 characters" }); continue; }
    if (existing.has(q.toLowerCase())) { errors.push({ row: i + 1, error: "Duplicate prompt" }); continue; }
    const setName = si >= 0 ? rows[i][si]?.trim() : "";
    const set = setName ? await prisma.promptSet.upsert({ where: { companyId_name: { companyId: auth.companyId, name: setName } }, create: { companyId: auth.companyId, name: setName }, update: {} }) : null;
    await prisma.prompt.create({
      data: { companyId: auth.companyId, query: q, promptSetId: set?.id ?? null, isFooter: fi >= 0 && /^(y|yes|true|1)$/i.test(rows[i][fi]?.trim() ?? ""), source: "MANUAL", versions: { create: { version: 1, text: q } } },
    });
    existing.add(q.toLowerCase());
    created++;
  }
  return NextResponse.json({ created, errors });
}
