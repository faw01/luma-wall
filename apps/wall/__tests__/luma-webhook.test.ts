import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  after: vi.fn(),
  mail: vi.fn(),
  sync: vi.fn(),
}));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/server/luma/sync", () => ({ syncHostedLuma: mocks.sync }));
vi.mock("@/server/credits/delivery", () => ({
  deliverHostedCredits: mocks.mail,
}));

import { POST } from "../app/api/webhooks/luma/route";

describe("Luma webhook boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.LUMA_WEBHOOK_SECRET = "whsec_test";
  });
  it("rejects forged requests before doing any work", async () => {
    const response = await POST(
      new Request("https://wall.test/api/webhooks/luma", {
        body: "{}",
        method: "POST",
      })
    );
    expect(response.status).toBe(401);
    expect(mocks.after).not.toHaveBeenCalled();
  });
  it("uses a signed event only as a refresh signal, never as guest data", async () => {
    const body = JSON.stringify({
      data: { user_email: "forged@example.com" },
      type: "guest.updated",
    });
    const time = Math.floor(Date.now() / 1000);
    const digest = createHmac("sha256", "whsec_test")
      .update(`${time}.${body}`)
      .digest("hex");
    const response = await POST(
      new Request("https://wall.test/api/webhooks/luma", {
        body,
        headers: { "webhook-signature": `t=${time},v1=${digest}` },
        method: "POST",
      })
    );
    expect(response.status).toBe(200);
    await mocks.after.mock.calls[0][0]();
    expect(mocks.sync).toHaveBeenCalledExactlyOnceWith();
    expect(mocks.mail).toHaveBeenCalledExactlyOnceWith();
  });
  it("keeps placeholder webhook credentials disabled", async () => {
    process.env.LUMA_WEBHOOK_SECRET = "whsec_replace_me";
    expect(
      (
        await POST(
          new Request("https://wall.test/api/webhooks/luma", { method: "POST" })
        )
      ).status
    ).toBe(503);
  });
});
