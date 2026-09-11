import nodemailer, { type Transporter } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Stable per recipient and code, so a retry never becomes a second message. */
  idempotencyKey?: string;
};

export type SendResult =
  | { ok: true; id: string | null }
  | { ok: false; error: string };

/** The one thing the wall knows about email: hand over a message, learn whether it was accepted. */
export type Mailer = {
  send: (mail: OutgoingEmail) => Promise<SendResult>;
};

export type SmtpTransport = Transporter<SMTPTransport.SentMessageInfo>;

/** Gmail over implicit TLS with an app password; nothing else is reachable through it. */
export function gmailTransport(auth: {
  user: string;
  pass: string;
}): SmtpTransport {
  return nodemailer.createTransport({
    auth,
    connectionTimeout: 8000,
    disableFileAccess: true,
    disableUrlAccess: true,
    greetingTimeout: 8000,
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    socketTimeout: 15_000,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  });
}

export function smtpMailer({
  transport,
  from,
}: {
  transport: SmtpTransport;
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
          : {
              error: "Gmail did not accept this recipient.",
              ok: false,
            };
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
