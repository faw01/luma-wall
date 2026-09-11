import { gmailTransport, type Mailer, smtpMailer } from "@repo/mail/mailer";
import { EVENT } from "../config";

export function gmailConfigured(): boolean {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

export function gmailMailer(): Mailer | null {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!(user && pass)) {
    return null;
  }
  return smtpMailer({
    from: `${EVENT.name} <${user}>`,
    transport: gmailTransport({ pass, user }),
  });
}
