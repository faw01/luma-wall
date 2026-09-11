import { createHash, createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const jar = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => jar }));

import {
  createSession,
  hasSession,
  sameOrigin,
  verifyPassword,
} from "../server/auth/session";

const password = "a-long-test-password-for-the-wall";
const FIRST_CHARACTER = /^./;
describe("projector session", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.WALL_PASSWORD_HASH = createHash("sha256")
      .update(password)
      .digest("hex");
    process.env.WALL_SESSION_SECRET =
      "a-test-session-secret-with-more-than-32-characters";
    process.env.VERCEL = "1";
  });
  it("checks the password and rejects short or wrong values", () => {
    expect(verifyPassword(password)).toBe(true);
    expect(verifyPassword(`${password}x`)).toBe(false);
    expect(verifyPassword("short")).toBe(false);
  });
  it("issues an HttpOnly secure cookie accepted by the server", async () => {
    await createSession();
    const [name, value, options] = jar.set.mock.calls[0];
    expect(name).toBe("grokbot-session");
    expect(options).toMatchObject({
      httpOnly: true,
      path: "/",
      sameSite: "strict",
      secure: true,
    });
    jar.get.mockReturnValue({ value });
    expect(await hasSession()).toBe(true);
    jar.get.mockReturnValue({ value: value.replace(FIRST_CHARACTER, "9") });
    expect(await hasSession()).toBe(false);
  });
  it("rejects expired, absent, and forged sessions", async () => {
    const expires = String(Date.now() - 1000);
    const signed = createHmac("sha256", process.env.WALL_SESSION_SECRET ?? "")
      .update(expires)
      .digest("base64url");
    jar.get.mockReturnValue({ value: `${expires}.${signed}` });
    expect(await hasSession()).toBe(false);
    jar.get.mockReturnValue({ value: `${Date.now() + 99_999}.forged` });
    expect(await hasSession()).toBe(false);
    jar.get.mockReturnValue(undefined);
    expect(await hasSession()).toBe(false);
  });
  it("checks the public Host header even when Next uses an internal request URL", () => {
    expect(
      sameOrigin(
        new Request("http://localhost/api/luma/sync", {
          headers: {
            host: "grokbot.vercel.app",
            origin: "https://grokbot.vercel.app",
          },
        })
      )
    ).toBe(true);
    expect(
      sameOrigin(
        new Request("http://localhost/api/luma/sync", {
          headers: {
            host: "grokbot.vercel.app",
            origin: "https://attacker.example",
          },
        })
      )
    ).toBe(false);
    expect(
      sameOrigin(
        new Request("http://localhost/api/luma/sync", {
          headers: { host: "grokbot.vercel.app" },
        })
      )
    ).toBe(false);
  });
});
