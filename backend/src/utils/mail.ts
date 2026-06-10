import nodemailer from "nodemailer";
import { env } from "../config/env.js";

type MailPayload = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

const hasSmtpConfig = Boolean(env.SMTP_HOST);

const transporter = hasSmtpConfig
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined
    })
  : null;

export const sendMail = async (payload: MailPayload) => {
  if (!transporter) {
    if (env.NODE_ENV !== "production") console.log("Email not sent because SMTP_HOST is not configured.", payload);
    return;
  }

  await transporter.sendMail({
    from: env.MAIL_FROM,
    ...payload
  });
};
