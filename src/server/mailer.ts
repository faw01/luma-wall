import { creditEmailFrom, resendApiKey } from "./config";
import nodemailer from "nodemailer";

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey?: string;
};

export type SendResult = { ok: true; id: string | null } | { ok: false; error: string };

export type Mailer = {
  send(mail: OutgoingEmail): Promise<SendResult>;
};

const RESEND_ENDPOINT = "https://api.resend.com/emails";

function messageOf(body: unknown, fallback: string): string {
  if (typeof body === "object" && body !== null && "message" in body) {
    return String((body as { message: unknown }).message);
  }
  return fallback;
}

function idOf(body: unknown): string | null {
  if (typeof body === "object" && body !== null && "id" in body) {
    return String((body as { id: unknown }).id);
  }
  return null;
}

/**
 * Resend adapter over plain fetch. No SDK: the API is one POST and this keeps
 * the door laptop's dependency list short.
 */
export function resendMailer(options: {
  apiKey: string;
  from: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Mailer {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8_000;
  return {
    async send(mail) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(RESEND_ENDPOINT, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${options.apiKey}`,
            "Content-Type": "application/json",
            ...(mail.idempotencyKey ? { "Idempotency-Key": mail.idempotencyKey } : {}),
          },
          body: JSON.stringify({
            from: options.from,
            to: [mail.to],
            subject: mail.subject,
            text: mail.text,
            html: mail.html,
          }),
          signal: controller.signal,
        });
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          return { ok: false, error: messageOf(body, `resend responded ${response.status}`) };
        }
        return { ok: true, id: idOf(body) };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** The configured mailer, or null when credit emails are not set up. */
export function mailerFromEnv(fetchImpl?: typeof fetch): Mailer | null {
  const smtp = smtpOptions();
  if (smtp) {
    const transport = nodemailer.createTransport(smtp);
    const from = creditEmailFrom() ?? smtp.auth.user;
    return {
      async send(mail) {
        try {
          const result = await transport.sendMail({
            from, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html,
            ...(mail.idempotencyKey ? { messageId: `<${mail.idempotencyKey}@luma-wall.local>` } : {}),
          });
          return result.accepted.length > 0
            ? { ok: true, id: result.messageId }
            : { ok: false, error: "The mail provider did not accept this recipient." };
        } catch (error) {
          return { ok: false, error: error instanceof Error ? error.message : String(error) };
        } finally { transport.close(); }
      },
    };
  }
  const apiKey = resendApiKey();
  const from = creditEmailFrom();
  if (!apiKey || !from) {
    return null;
  }
  return resendMailer(fetchImpl ? { apiKey, from, fetchImpl } : { apiKey, from });
}

function smtpOptions() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  if (!user || !pass) return null;
  const port = Number(process.env.SMTP_PORT ?? "465");
  if (port !== 465 && port !== 587) throw new Error("Use SMTP port 465 or 587 with TLS.");
  return {
    host: process.env.SMTP_HOST ?? "smtp.gmail.com", port, secure: port === 465,
    requireTLS: true, auth: { user, pass },
    tls: { minVersion: "TLSv1.2" as const, rejectUnauthorized: true },
    connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 15_000,
    disableFileAccess: true, disableUrlAccess: true,
  };
}

export function mailConfiguration(): { provider: "smtp" | "resend" | "none"; from: string | null } {
  const smtp = smtpOptions();
  if (smtp) return { provider: "smtp", from: creditEmailFrom() ?? smtp.auth.user };
  if (resendApiKey() && creditEmailFrom()) return { provider: "resend", from: creditEmailFrom() ?? null };
  return { provider: "none", from: null };
}

export async function verifySmtp(): Promise<void> {
  const options = smtpOptions();
  if (!options) throw new Error("Configure SMTP_USER and SMTP_PASSWORD first.");
  const transport = nodemailer.createTransport(options);
  try { await transport.verify(); } finally { transport.close(); }
}
