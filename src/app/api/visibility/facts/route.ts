import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { companyOr401, bad } from "@/lib/visibility/apiAuth";

export async function GET() {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const facts = await prisma.brandFact.findMany({ where: { companyId: auth.companyId }, orderBy: [{ key: "asc" }, { validFrom: "desc" }] });
  return NextResponse.json({ facts });
}

/** Create a fact, or a new value for an existing key (the old value is kept with validTo, for "outdated" detection). */
export async function POST(request: Request) {
  const auth = await companyOr401();
  if (auth.error) return auth.error;
  const b = await request.json();
  const key = String(b.key ?? "").trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").slice(0, 64);
  const value = String(b.value ?? "").trim();
  if (!key || !value) return bad("key and value are required");
  const now = new Date();
  await prisma.brandFact.updateMany({ where: { companyId: auth.companyId, key, validTo: null }, data: { validTo: now } });
  const fact = await prisma.brandFact.create({
    data: {
      companyId: auth.companyId, key, label: String(b.label ?? key.replace(/_/g, " ")).slice(0, 255), value, unit: b.unit ? String(b.unit).slice(0, 32) : null,
      origin: "USER", confirmed: b.confirmed !== false, severity: ["URGENT", "HIGH", "NORMAL"].includes(b.severity) ? b.severity : "NORMAL",
      validFrom: b.validFrom ? new Date(b.validFrom) : now,
    },
  });
  return NextResponse.json({ fact });
}
