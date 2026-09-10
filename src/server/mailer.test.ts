import { describe, expect, it } from "vitest";
import { resendMailer } from "./mailer";

const mail = { to: "faw@example.com", subject: "hi", text: "t", html: "<p>t</p>" };

type Capture = { init?: RequestInit; url?: string };

function fakeFetch(status: number, body: unknown, capture: Capture): typeof fetch {
  const impl = async (url: string | URL | Request, init?: RequestInit) => {
    capture.url = String(url);
    capture.init = init;
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  };
  return impl as typeof fetch;
}

describe("resendMailer", () => {
  it("posts one email to Resend with the bearer key", async () => {
    const capture: Capture = {};
    const mailer = resendMailer({
      apiKey: "re_test",
      from: "credits@example.com",
      fetchImpl: fakeFetch(200, { id: "msg_1" }, capture),
    });
    const result = await mailer.send(mail);
    expect(result).toEqual({ ok: true, id: "msg_1" });
    expect(capture.url).toBe("https://api.resend.com/emails");
    expect(capture.init?.method).toBe("POST");
    const headers = capture.init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer re_test");
    const sent = JSON.parse(String(capture.init?.body)) as Record<string, unknown>;
    expect(sent).toMatchObject({
      from: "credits@example.com",
      to: ["faw@example.com"],
      subject: "hi",
    });
  });

  it("reports provider errors without throwing", async () => {
    const mailer = resendMailer({
      apiKey: "re_test",
      from: "x@example.com",
      fetchImpl: fakeFetch(422, { message: "invalid to" }, {}),
    });
    expect(await mailer.send(mail)).toEqual({ ok: false, error: "invalid to" });
  });

  it("reports network failures without throwing", async () => {
    const failing = async () => {
      throw new Error("offline");
    };
    const mailer = resendMailer({
      apiKey: "re_test",
      from: "x@example.com",
      fetchImpl: failing as unknown as typeof fetch,
    });
    expect(await mailer.send(mail)).toEqual({ ok: false, error: "offline" });
  });
});
