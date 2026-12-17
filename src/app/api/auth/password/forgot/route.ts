import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { createResetToken, RESET_TTL_MS } from "@/lib/password-reset";

const SENT = {
  ok: true,
  message: "If an account exists for that email or username, we've sent a link to reset the password.",
};

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * Email a password reset link. Always answers the same way, so the form can't be used
 * to find out which emails have accounts.
 */
export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const login = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  if (!login) return NextResponse.json({ error: "Enter your email or username." }, { status: 400 });

  const company = await prisma.company.findFirst({
    where: { OR: [{ email: login }, { userName: login }] },
    select: { id: true, name: true, email: true, password: true },
  });
  if (!company?.email) return NextResponse.json(SENT);

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin).replace(/\/$/, "");
  const link = `${appUrl}/reset-password?token=${encodeURIComponent(createResetToken(company.id, company.password))}`;
  const minutes = Math.round(RESET_TTL_MS / 60000);

  try {
    await sendEmail({
      to: company.email,
      subject: "Reset your Floatic password",
      text:
        `Someone asked to reset the password for ${company.name} on Floatic.\n\n` +
        `Set a new password here (the link works once, for ${minutes} minutes):\n${link}\n\n` +
        `If this wasn't you, ignore this email. Your password stays the same.`,
      html: `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#111">
  <h1 style="font-size:20px;margin:0 0 12px">Reset your password</h1>
  <p style="font-size:14px;line-height:1.6;margin:0 0 20px">Someone asked to reset the password for <strong>${escapeHtml(company.name)}</strong> on Floatic.</p>
  <a href="${link}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:10px">Set a new password</a>
  <p style="font-size:12px;line-height:1.6;color:#666;margin:20px 0 0">The link works once, for ${minutes} minutes. If this wasn't you, ignore this email: your password stays the same.</p>
</div>`,
    });
  } catch (err) {
    console.error("[auth/password/forgot] email failed:", err);
    return NextResponse.json({ error: "We couldn't send the email right now. Please try again." }, { status: 502 });
  }

  return NextResponse.json(SENT);
}
