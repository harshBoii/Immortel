/**
 * Transactional email. Uses Resend when RESEND_API_KEY is set; otherwise the email is logged
 * (and returned as { delivered: false, logged: true }) so flows keep working in dev.
 */
export type EmailInput = { to: string | string[]; subject: string; html: string; text?: string };

export async function sendEmail(input: EmailInput): Promise<{ delivered: boolean; logged?: boolean; id?: string; error?: string }> {
  const to = (Array.isArray(input.to) ? input.to : [input.to]).filter(Boolean);
  if (!to.length) return { delivered: false, error: "no recipients" };
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    // Outside production, include the text so flows like the "forget me" code can be tested locally.
    const body = process.env.NODE_ENV === "production" ? "" : ` text="${(input.text ?? input.html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 300)}"`;
    console.info(`[email:logged] to=${to.join(",")} subject="${input.subject}"${body}`);
    return { delivered: false, logged: true };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "Immortel <alerts@immortel.ai>",
        to,
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) return { delivered: false, error: data.message || `HTTP ${res.status}` };
    return { delivered: true, id: data.id };
  } catch (e) {
    return { delivered: false, error: String(e) };
  }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
