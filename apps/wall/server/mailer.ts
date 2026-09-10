import nodemailer from "nodemailer";
import { creditEmailFrom, resendApiKey } from "./config";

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
  const timeoutMs = options.timeoutMs ?? 8000;
  return {
    async send(mail) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(RESEND_ENDPOINT, {
          body: JSON.stringify({
            from: options.from,
            html: mail.html,
            subject: mail.subject,
            text: mail.text,
            to: [mail.to],
          }),
          headers: {
            Authorization: `Bearer ${options.apiKey}`,
            "Content-Type": "application/json",
            ...(mail.idempotencyKey
              ? { "Idempotency-Key": mail.idempotencyKey }
              : {}),
          },
          method: "POST",
          signal: controller.signal,
        });
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          return {
            error: messageOf(body, `resend responded ${response.status}`),
            ok: false,
          };
        }
        return { id: idOf(body), ok: true };
      } catch (error) {
        return {
          error: error instanceof Error ? error.message : String(error),
          ok: false,
        };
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
                error: "The mail provider did not accept this recipient.",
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
  const apiKey = resendApiKey();
  const from = creditEmailFrom();
  if (!(apiKey && from)) {
    return null;
  }
  return resendMailer(
    fetchImpl ? { apiKey, fetchImpl, from } : { apiKey, from }
  );
}

function smtpOptions() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  if (!(user && pass)) {
    return null;
  }
  const port = Number(process.env.SMTP_PORT ?? "465");
  if (port !== 465 && port !== 587) {
    throw new Error("Use SMTP port 465 or 587 with TLS.");
  }
  return {
    auth: { pass, user },
    connectionTimeout: 8000,
    disableFileAccess: true,
    disableUrlAccess: true,
    greetingTimeout: 8000,
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port,
    requireTLS: true,
    secure: port === 465,
    socketTimeout: 15_000,
    tls: { minVersion: "TLSv1.2" as const, rejectUnauthorized: true },
  };
}

export function mailConfiguration(): {
  provider: "smtp" | "resend" | "none";
  from: string | null;
} {
  const smtp = smtpOptions();
  if (smtp) {
    return { from: creditEmailFrom() ?? smtp.auth.user, provider: "smtp" };
  }
  if (resendApiKey() && creditEmailFrom()) {
    return { from: creditEmailFrom() ?? null, provider: "resend" };
  }
  return { from: null, provider: "none" };
}

export async function verifySmtp(): Promise<void> {
  const options = smtpOptions();
  if (!options) {
    throw new Error("Configure SMTP_USER and SMTP_PASSWORD first.");
  }
  const transport = nodemailer.createTransport(options);
  try {
    await transport.verify();
  } finally {
    transport.close();
  }
}
