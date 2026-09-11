import nodemailer, { type Transporter } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { EVENT } from "./config";

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey?: string;
};

export type SendResult =
  | { ok: true; id: string | null }
  | { ok: false; error: string };

export type Mailer = {
  send: (mail: OutgoingEmail) => Promise<SendResult>;
};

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
    transport: nodemailer.createTransport({
      auth: { pass, user },
      connectionTimeout: 8000,
      disableFileAccess: true,
      disableUrlAccess: true,
      greetingTimeout: 8000,
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      socketTimeout: 15_000,
      tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
    }),
  });
}

export function smtpMailer({
  transport,
  from,
}: {
  transport: Transporter<SMTPTransport.SentMessageInfo>;
  from: string;
}): Mailer {
  return {
    async send(mail) {
      try {
        const result = await transport.sendMail({
          from,
          html: mail.html,
          subject: mail.subject,
          text: mail.text,
          to: mail.to,
          ...(mail.idempotencyKey
            ? { messageId: `<${mail.idempotencyKey}@luma-wall.local>` }
            : {}),
        });
        return result.accepted.length > 0
          ? { id: result.messageId, ok: true }
          : { error: "Gmail did not accept this recipient.", ok: false };
      } catch (error) {
        return {
          error: error instanceof Error ? error.message : String(error),
          ok: false,
        };
      } finally {
        transport.close();
      }
    },
  };
}
