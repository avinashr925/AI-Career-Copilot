import nodemailer from "nodemailer";
import { env } from "@config/env";
import { logger } from "@utils/logger";

const transporter =
  env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT ?? 587,
        secure: env.SMTP_PORT === 465,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      })
    : null;

interface SendMailInput {
  to: string;
  subject: string;
  html: string;
}

export async function sendMail({ to, subject, html }: SendMailInput): Promise<void> {
  if (!transporter) {
    // In dev without SMTP configured, log instead of failing the request flow.
    logger.warn({ msg: "SMTP not configured — email not sent", to, subject });
    return;
  }
  await transporter.sendMail({ from: env.EMAIL_FROM, to, subject, html });
}

export function verificationEmailTemplate(name: string, verifyUrl: string): string {
  return `<div style="font-family:sans-serif;max-width:480px;margin:auto">
    <h2>Welcome to Career Copilot, ${name} 👋</h2>
    <p>Please verify your email address to activate your account.</p>
    <a href="${verifyUrl}" style="display:inline-block;padding:12px 20px;background:#4f46e5;color:#fff;border-radius:8px;text-decoration:none">Verify Email</a>
    <p style="color:#64748b;font-size:12px">This link expires in 24 hours.</p>
  </div>`;
}

export function resetPasswordEmailTemplate(name: string, resetUrl: string): string {
  return `<div style="font-family:sans-serif;max-width:480px;margin:auto">
    <h2>Password reset request</h2>
    <p>Hi ${name}, click below to reset your password. If you didn't request this, ignore this email.</p>
    <a href="${resetUrl}" style="display:inline-block;padding:12px 20px;background:#4f46e5;color:#fff;border-radius:8px;text-decoration:none">Reset Password</a>
    <p style="color:#64748b;font-size:12px">This link expires in 1 hour.</p>
  </div>`;
}
