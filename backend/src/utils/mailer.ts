import nodemailer from "nodemailer";
import { env } from "@config/env";
import { logger } from "@utils/logger";

const transporter =
  env.NODE_ENV !== "test" && env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT ?? 587,
        secure: env.SMTP_PORT === 465,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      })
    : null;

export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface SendMailInput {
  to: string;
  subject: string;
  html: string;
}

export function isMailerConfigured(): boolean {
  return Boolean(transporter);
}

export async function sendMail({ to, subject, html }: SendMailInput): Promise<{ sent: boolean }> {
  if (!transporter) {
    logger.warn({ msg: "SMTP not configured — email not sent", to, subject });
    return { sent: false };
  }
  try {
    await transporter.sendMail({ from: env.EMAIL_FROM, to, subject, html });
    return { sent: true };
  } catch (err) {
    logger.error({ msg: "Failed to send email via SMTP", err, to, subject });
    return { sent: false };
  }
}

export function verificationEmailTemplate(name: string, verifyUrl: string): string {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(verifyUrl);
  return `<div style="font-family:sans-serif;max-width:480px;margin:auto">
    <h2>Welcome to Career Copilot, ${safeName}</h2>
    <p>Please verify your email address to activate your account.</p>
    <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#4f46e5;color:#fff;border-radius:8px;text-decoration:none">Verify Email</a>
    <p style="color:#64748b;font-size:12px">This link expires in 24 hours.</p>
  </div>`;
}

export function resetPasswordEmailTemplate(name: string, resetUrl: string): string {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);
  return `<div style="font-family:sans-serif;max-width:480px;margin:auto">
    <h2>Password reset request</h2>
    <p>Hi ${safeName}, click below to reset your password. If you didn't request this, ignore this email.</p>
    <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#4f46e5;color:#fff;border-radius:8px;text-decoration:none">Reset Password</a>
    <p style="color:#64748b;font-size:12px">This link expires in 1 hour.</p>
  </div>`;
}
