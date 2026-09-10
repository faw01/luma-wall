import { describe, expect, it } from "vitest";
import { resendMailer } from "./mailer";

const mail = {
  html: "<p>t</p>",
  subject: "hi",
  text: "t",
  to: "faw@example.com",
};

type Capture = { init?: RequestInit; url?: string };

function fakeFetch(
  status: number,
  body: unknown,
  capture: Capture
): typeof fetch {
  const impl = (url: string | URL | Request, init?: RequestInit) => {
    capture.url = String(url);
    capture.init = init;
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        headers: { "content-type": "application/json" },
        status,
      })
    );
  };
  return impl as typeof fetch;
}

describe("resendMailer", () => {
  it("posts one email to Resend with the bearer key", async () => {
    const capture: Capture = {};
    const mailer = resendMailer({
      apiKey: "re_test",
      fetchImpl: fakeFetch(200, { id: "msg_1" }, capture),
      from: "credits@example.com",
    });
    const result = await mailer.send(mail);
    expect(result).toEqual({ id: "msg_1", ok: true });
    expect(capture.url).toBe("https://api.resend.com/emails");
    expect(capture.init?.method).toBe("POST");
    const headers = capture.init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer re_test");
    const sent = JSON.parse(String(capture.init?.body)) as Record<
      string,
      unknown
    >;
    expect(sent).toMatchObject({
      from: "credits@example.com",
      subject: "hi",
      to: ["faw@example.com"],
    });
  });

  it("reports provider errors without throwing", async () => {
    const mailer = resendMailer({
      apiKey: "re_test",
      fetchImpl: fakeFetch(422, { message: "invalid to" }, {}),
      from: "x@example.com",
    });
    expect(await mailer.send(mail)).toEqual({ error: "invalid to", ok: false });
  });

  it("reports network failures without throwing", async () => {
    const failing = () => Promise.reject(new Error("offline"));
    const mailer = resendMailer({
      apiKey: "re_test",
      fetchImpl: failing as unknown as typeof fetch,
      from: "x@example.com",
    });
    expect(await mailer.send(mail)).toEqual({ error: "offline", ok: false });
  });
});
