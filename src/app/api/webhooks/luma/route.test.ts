import { createHmac } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { emptyBoard } from "@/domain/checkin";
import { resetStore, snapshot } from "@/server/store";

process.env.LUMA_WEBHOOK_SECRET = "whsec_test_secret";
process.env.BOARD_DATA_FILE = path.join(
  mkdtempSync(path.join(tmpdir(), "checkin-")),
  "board.json",
);
process.env.CREDIT_CODES = "GB-001,GB-002";

function sign(body: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const digest = createHmac("sha256", "whsec_test_secret")
    .update(`${nowSec}.${body}`)
    .digest("hex");
  return `t=${nowSec},v1=${digest}`;
}

const body = JSON.stringify({
  type: "guest.updated",
  data: {
    id: "gst-faw",
    user_email: "faw@example.com",
    user_first_name: "faw",
    event_tickets: [{ id: "tkt-1", checked_in_at: "2026-09-03T12:00:00.000Z" }],
  },
});

describe("POST /api/webhooks/luma", () => {
  beforeEach(() => {
    resetStore(emptyBoard({ unusedCodes: ["GB-001", "GB-002"] }));
  });

  it("accepts a signed check-in and stays idempotent", async () => {
    const { POST } = await import("./route");
    const header = sign(body);
    const first = await POST(
      new Request("http://localhost/api/webhooks/luma", {
        method: "POST",
        headers: { "webhook-signature": header },
        body,
      }),
    );
    const second = await POST(
      new Request("http://localhost/api/webhooks/luma", {
        method: "POST",
        headers: { "webhook-signature": header },
        body,
      }),
    );

    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({
      ok: true,
      result: "checkedIn",
      credit: "code",
    });
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({
      ok: true,
      result: "duplicate",
      credit: null,
    });
    expect(snapshot().checkedIn).toBe(1);
  });

  it("rejects a bad signature", async () => {
    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://localhost/api/webhooks/luma", {
        method: "POST",
        headers: { "webhook-signature": "t=1,v1=deadbeef" },
        body,
      }),
    );
    expect(response.status).toBe(401);
    expect(snapshot().checkedIn).toBe(0);
  });
});
