
import "dotenv/config";
import nodemailer from "nodemailer";
import type { Attachment } from "nodemailer/lib/mailer";

const smtpHost = process.env.SMTP_HOST;
const smtpPort = Number(process.env.SMTP_PORT) || 587;
const smtpUser = process.env.SMTP_USER;
const smtpPassword = process.env.SMTP_PASSWORD;

if (!smtpHost || !smtpUser || !smtpPassword) {
  throw new Error("SMTP configuration is missing in the .env file.");
}

export const emailTransporter = nodemailer.createTransport({
  host: smtpHost,
  port: smtpPort,
  secure: smtpPort === 465,
  auth: {
    user: smtpUser,
    pass: smtpPassword,
  },
});

export async function sendEmail(
  to: string,
  subject: string,
  body: string,
  from?: string,
  attachments: Attachment[] = []
) {
  // Convert HTML content into readable plain text.
  const plainText = body
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

  // Preserve formatted HTML from the rich-text editor.
  // If the body has no HTML tags, convert newlines to HTML breaks.
  const htmlBody = /<\/?[a-z][\s\S]*>/i.test(body)
    ? body
    : `<div>${body.replace(/\n/g, "<br>")}</div>`;

  const info = await emailTransporter.sendMail({
    from: from || `"ReachInbox" <${smtpUser}>`,
    to,
    subject,
    text: plainText,
    html: htmlBody,
    attachments,
  });

  return {
    messageId: info.messageId,
    previewUrl: nodemailer.getTestMessageUrl(info),
  };
}
