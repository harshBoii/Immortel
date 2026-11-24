import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function companyOr401(): Promise<{ companyId: string; error?: undefined } | { error: NextResponse; companyId?: undefined }> {
  const s = await getSession();
  if (!s?.companyId) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  return { companyId: s.companyId };
}

export function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function csv(rows: Array<Record<string, unknown>>, filename: string) {
  const headers = rows.length ? Object.keys(rows[0]) : [];
  const esc = (v: unknown) => {
    const s = v == null ? "" : Array.isArray(v) ? v.join("; ") : v instanceof Date ? v.toISOString() : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
  return new NextResponse(body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"` },
  });
}
