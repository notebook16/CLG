import nodemailer from "nodemailer";
import { config } from "../config.js";

export async function sendRecruiterEmail(args: { to: string; subject: string; body: string }) {
  if (!config.smtpHost || !config.smtpUser || !config.smtpPass) {
    return { accepted: false, response: "SMTP not configured" };
  }

  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpPort === 465,
    auth: { user: config.smtpUser, pass: config.smtpPass }
  });

  const result = await transporter.sendMail({
    from: config.smtpFrom,
    to: args.to,
    subject: args.subject,
    text: args.body
  });
  return { accepted: true, response: result.response };
}
