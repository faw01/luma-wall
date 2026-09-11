import { describe, expect, it, vi } from "vitest";
import { type SmtpTransport, smtpMailer } from "../mailer";

const mail = {
  html: "<p>t</p>",
  idempotencyKey: "credit-abc",
  subject: "hi",
  text: "t",
  to: "faw@example.com",
};

function fakeTransport(sendMail: SmtpTransport["sendMail"]): SmtpTransport {
  return { close: vi.fn(), sendMail } as unknown as SmtpTransport;
}

describe("smtpMailer", () => {
  it("sends from the configured sender with a stable message id", async () => {
    const sendMail = vi.fn().mockResolvedValue({
      accepted: ["faw@example.com"],
      messageId: "msg-1",
    });
    const transport = fakeTransport(sendMail);
    const result = await smtpMailer({
      from: "wall@example.com",
      transport,
    }).send(mail);
    expect(result).toEqual({ id: "msg-1", ok: true });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "wall@example.com",
        messageId: "<credit-abc@luma-wall.local>",
        to: "faw@example.com",
      })
    );
    expect(transport.close).toHaveBeenCalled();
  });

  it("reports a rejected recipient and a transport failure without throwing", async () => {
    const rejected = smtpMailer({
      from: "wall@example.com",
      transport: fakeTransport(
        vi.fn().mockResolvedValue({ accepted: [], messageId: "x" })
      ),
    });
    expect((await rejected.send(mail)).ok).toBe(false);
    const failing = smtpMailer({
      from: "wall@example.com",
      transport: fakeTransport(vi.fn().mockRejectedValue(new Error("offline"))),
    });
    expect(await failing.send(mail)).toEqual({ error: "offline", ok: false });
  });
});
