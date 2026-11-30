import "server-only";

import { Resend } from "resend";

import { env, integrations } from "@/env";

let resend: Resend | null | undefined;

function getResend() {
  if (resend !== undefined) return resend;
  resend = integrations.email ? new Resend(env.RESEND_API_KEY) : null;
  return resend;
}

export type EmailMessage = { to: string; subject: string; html: string; text: string };

/** Sends a transactional e-mail via Resend (logs to the console when not configured). */
export async function sendEmail(message: EmailMessage): Promise<boolean> {
  const client = getResend();
  if (!client) {
    if (env.NODE_ENV !== "production") {
      console.info(`[email:dev] to=${message.to} subject="${message.subject}"\n${message.text}`);
    }
    return false;
  }
  try {
    const { error } = await client.emails.send({
      from: env.EMAIL_FROM,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
    if (error) {
      console.error("[email] resend error", error);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[email] send failed", error);
    return false;
  }
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Minimal, responsive, brand-consistent HTML e-mail layout. */
export function renderEmail(opts: { title: string; body: string; ctaLabel?: string; ctaUrl?: string; footer: string }) {
  const cta =
    opts.ctaLabel && opts.ctaUrl
      ? `<tr><td style="padding:8px 32px 32px"><a href="${escapeHtml(opts.ctaUrl)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">${escapeHtml(opts.ctaLabel)}</a></td></tr>`
      : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0b0b0c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#0b0b0c;padding:20px 32px;color:#ffffff;font-size:20px;font-weight:800;letter-spacing:-0.02em">Auto<span style="color:#3b82f6">Savdo</span></td></tr>
<tr><td style="padding:32px 32px 8px;font-size:20px;font-weight:700">${escapeHtml(opts.title)}</td></tr>
<tr><td style="padding:8px 32px 16px;font-size:15px;line-height:1.6;color:#3f3f46">${escapeHtml(opts.body).replace(/\n/g, "<br>")}</td></tr>
${cta}
<tr><td style="padding:16px 32px;border-top:1px solid #eeeef0;font-size:12px;color:#71717a">${escapeHtml(opts.footer)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${opts.title}\n\n${opts.body}${opts.ctaUrl ? `\n\n${opts.ctaLabel}: ${opts.ctaUrl}` : ""}\n\n${opts.footer}`;
  return { html, text };
}
