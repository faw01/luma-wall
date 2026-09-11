import nodemailer from "nodemailer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gmailConfigured, gmailMailer } from "../server/credits/mailer";

const transport = vi.hoisted(() => ({ close: vi.fn(), sendMail: vi.fn() }));
vi.mock("nodemailer", () => ({
  default: { createTransport: vi.fn(() => transport) },
}));

const mail = {
  html: "<p>Your test credit</p>",
  idempotencyKey: "credit-test",
  subject: "Your credit",
  text: "Your test credit",
  to: "guest@example.com",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("GMAIL_USER", "grokbotmeetup@gmail.com");
  vi.stubEnv("GMAIL_APP_PASSWORD", "test-app-password");
  transport.sendMail.mockResolvedValue({
    accepted: [mail.to],
    messageId: "gmail-test",
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("Gmail delivery", () => {
  it.each(["GMAIL_USER", "GMAIL_APP_PASSWORD"])(
    "stays unconfigured when %s is missing",
    (key) => {
      vi.stubEnv(key, "");
      expect(gmailConfigured()).toBe(false);
      expect(gmailMailer()).toBeNull();
      expect(nodemailer.createTransport).not.toHaveBeenCalled();
    }
  );

  it("sends the credit through Gmail with the meetup sender", async () => {
    expect(gmailConfigured()).toBe(true);
    expect(await gmailMailer()?.send(mail)).toEqual({
      id: "gmail-test",
      ok: true,
    });
    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        auth: {
          pass: "test-app-password",
          user: "grokbotmeetup@gmail.com",
        },
        disableFileAccess: true,
        disableUrlAccess: true,
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
      })
    );
    expect(transport.sendMail).toHaveBeenCalledWith({
      from: "Grok Bot Meetup Kuala Lumpur <grokbotmeetup@gmail.com>",
      html: mail.html,
      messageId: "<credit-test@luma-wall.local>",
      subject: mail.subject,
      text: mail.text,
      to: mail.to,
    });
    expect(transport.close).toHaveBeenCalledOnce();
  });

  it("reports a rejected recipient as a failed delivery", async () => {
    transport.sendMail.mockResolvedValue({ accepted: [], messageId: "" });
    expect(await gmailMailer()?.send(mail)).toEqual({
      error: "Gmail did not accept this recipient.",
      ok: false,
    });
    expect(transport.close).toHaveBeenCalledOnce();
  });

  it("reports a connection failure and closes the transport", async () => {
    transport.sendMail.mockRejectedValue(new Error("Connection timed out"));
    expect(await gmailMailer()?.send(mail)).toEqual({
      error: "Connection timed out",
      ok: false,
    });
    expect(transport.close).toHaveBeenCalledOnce();
  });
});
