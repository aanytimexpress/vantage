import nodemailer from "nodemailer";
import { SUPER_ADMIN_EMAIL } from "./users";

// Branded account emails (verify email, reset password), sent from the site's Gmail with an App Password.
// Gmail signs every message (DKIM/SPF), so these land in the inbox far more often than Firebase's default sender.
export const brandMailReady = () => Boolean(process.env.GMAIL_APP_PASSWORD);

type Kind = "verify" | "reset";
const COPY: Record<
  Kind,
  {
    subject: string;
    preheader: string;
    title: string;
    body: string;
    button: string;
    note: string;
  }
> = {
  verify: {
    subject: "Confirm your email for BAPPI.ONLINE",
    preheader: "One click to finish creating your account.",
    title: "Confirm your email",
    body: "Thanks for joining BAPPI.ONLINE, your all-in-one digital workspace. Confirm this email address to finish creating your account.",
    button: "Confirm email address",
    note: "This link works for 3 days. If you didn't create an account, you can safely ignore this email.",
  },
  reset: {
    subject: "Reset your BAPPI.ONLINE password",
    preheader: "Choose a new password for your account.",
    title: "Reset your password",
    body: "We got a request to reset the password for your BAPPI.ONLINE account. Choose a new password with the button below.",
    button: "Choose a new password",
    note: "This link works for 1 hour. If you didn't ask for this, ignore this email; your password stays the same.",
  },
};
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

// Table-based layout with inline styles so it looks the same in Gmail, Outlook and phone mail apps.
function html(kind: Kind, name: string, link: string, site: string) {
  const c = COPY[kind];
  const year = new Date().getFullYear();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${c.subject}</title></head>
<body style="margin:0;padding:0;background:#0f1014;-webkit-font-smoothing:antialiased">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${c.preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0f1014;padding:40px 16px">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
    <tr><td align="center" style="padding:0 0 24px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="width:44px;height:44px;border-radius:12px;background:#6d5dfc;background-image:linear-gradient(135deg,#5865f2,#8b5cf6);color:#ffffff;font:800 24px/44px 'Segoe UI',Arial,sans-serif;text-align:center">B</td>
        <td style="padding-left:12px;font:800 18px 'Segoe UI',Arial,sans-serif;color:#ffffff;letter-spacing:.3px">BAPPI.ONLINE<div style="font:400 12px 'Segoe UI',Arial,sans-serif;color:#9a9ca5;letter-spacing:0">Your all-in-one digital workspace</div></td>
      </tr></table>
    </td></tr>
    <tr><td style="background:#1a1b20;border:1px solid #2b2d35;border-radius:16px;overflow:hidden">
      <div style="height:4px;background:#6d5dfc;background-image:linear-gradient(90deg,#5865f2,#8b5cf6,#ec4899)"></div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:36px 36px 32px;font-family:'Segoe UI',Arial,sans-serif">
        <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;font-weight:800;color:#ffffff">${c.title}</h1>
        <p style="margin:0 0 8px;font-size:15px;line-height:1.65;color:#d5d6db">Hi ${esc(name)},</p>
        <p style="margin:0 0 28px;font-size:15px;line-height:1.65;color:#d5d6db">${c.body}</p>
        <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:10px;background:#5865f2;background-image:linear-gradient(135deg,#5865f2,#8b5cf6)">
          <a href="${link}" target="_blank" style="display:inline-block;padding:14px 28px;font:700 15px 'Segoe UI',Arial,sans-serif;color:#ffffff;text-decoration:none;border-radius:10px">${c.button} &rarr;</a>
        </td></tr></table>
        <p style="margin:28px 0 6px;font-size:13px;line-height:1.6;color:#9a9ca5">Button not working? Copy this link into your browser:</p>
        <p style="margin:0 0 24px;font-size:12px;line-height:1.6;word-break:break-all"><a href="${link}" style="color:#a5adff;text-decoration:none">${link}</a></p>
        <div style="padding:14px 16px;border-radius:10px;background:#14261c;border:1px solid #23533a;font-size:13px;line-height:1.55;color:#9fe3bb">&#128274; ${c.note}</div>
      </td></tr></table>
    </td></tr>
    <tr><td align="center" style="padding:24px 12px 0;font:400 12px/1.6 'Segoe UI',Arial,sans-serif;color:#6f727c">
      Sent by <a href="${site}" style="color:#a5adff;text-decoration:none">BAPPI.ONLINE</a> because someone used this address on our sign-in page.<br>&copy; ${year} BAPPI.ONLINE &middot; Image tools, design tools and team hours in one place.
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}
const text = (kind: Kind, name: string, link: string) =>
  `Hi ${name},\n\n${COPY[kind].body}\n\n${COPY[kind].button}: ${link}\n\n${COPY[kind].note}\n\n– BAPPI.ONLINE`;

export async function sendBrandMail(
  kind: Kind,
  to: string,
  name: string,
  link: string,
  site: string,
) {
  const user = process.env.GMAIL_USER || SUPER_ADMIN_EMAIL;
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!pass) throw new Error("GMAIL_APP_PASSWORD is not set");
  const transport = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });
  await transport.sendMail({
    from: { name: "BAPPI.ONLINE", address: user },
    replyTo: user,
    to,
    subject: COPY[kind].subject,
    text: text(kind, name, link),
    html: html(kind, name, link, site),
    headers: { "X-Entity-Ref-ID": `${kind}-${Date.now()}` },
  });
}
