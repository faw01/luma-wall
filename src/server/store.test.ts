import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { emptyBoard } from "@/domain/checkin";
import type { Mailer } from "./mailer";
import { getBoard, ingestPayload, resetStore, snapshot } from "./store";

process.env.BOARD_DATA_FILE = path.join(
  mkdtempSync(path.join(tmpdir(), "checkin-store-")),
  "board.json",
);

function payload(id: string) {
  return {
    type: "guest.updated",
    data: {
      id,
      user_email: `${id}@example.com`,
      user_first_name: id,
      event_tickets: [{ id: `tkt-${id}`, checked_in_at: "2026-09-03T12:00:00.000Z" }],
    },
  };
}

describe("ingestPayload", () => {
  beforeEach(() => {
    resetStore(emptyBoard({ unusedCodes: ["GB-001"] }));
  });

  it("emails the code when a mailer is configured and records it", async () => {
    const sent: string[] = [];
    const mailer: Mailer = {
      async send(mail) {
        sent.push(`${mail.to}|${mail.subject}`);
        return { ok: true, id: "msg_42" };
      },
    };
    const outcome = await ingestPayload(payload("faw"), { mailer, now: () => 123 });
    expect(outcome.effect.kind).toBe("checkedIn");
    expect(outcome.credit).toEqual({ kind: "code", code: "GB-001" });
    expect(outcome.email).toBe("sent");
    expect(sent).toEqual([
      "faw@example.com|Your Grok Bot credits from Grok Bot Meetup Kuala Lumpur",
    ]);
    expect(getBoard().creditEmails).toEqual({
      "faw@example.com": { status: "sent", at: 123, id: "msg_42" },
    });
  });

  it("still counts the guest when the send fails", async () => {
    const mailer: Mailer = {
      async send() {
        return { ok: false, error: "boom" };
      },
    };
    const outcome = await ingestPayload(payload("ravi"), { mailer, now: () => 7 });
    expect(outcome.email).toBe("failed");
    expect(snapshot().checkedIn).toBe(1);
    expect(getBoard().creditEmails["ravi@example.com"]).toEqual({
      status: "failed",
      at: 7,
      error: "boom",
    });
  });

  it("skips mail without a mailer, without a code, or on a duplicate", async () => {
    const first = await ingestPayload(payload("mei"), { mailer: null });
    expect(first.email).toBe("skipped");
    const mailer: Mailer = {
      async send() {
        return { ok: true, id: null };
      },
    };
    const duplicate = await ingestPayload(payload("mei"), { mailer });
    expect(duplicate.effect.kind).toBe("duplicate");
    expect(duplicate.email).toBe("skipped");
    const noCode = await ingestPayload(payload("hafiz"), { mailer });
    expect(noCode.credit).toEqual({ kind: "noneAvailable" });
    expect(noCode.email).toBe("skipped");
    expect(snapshot().recent.map((r) => r.name)).toEqual(["mei", "hafiz"]);
  });

  it("applies simultaneous deliveries one at a time", async () => {
    resetStore(emptyBoard({ unusedCodes: ["GB-001", "GB-002"] }));
    const mailer: Mailer = {
      send() {
        return new Promise((resolve) => {
          setTimeout(() => resolve({ ok: true, id: null }), 30);
        });
      },
    };
    const [a, b] = await Promise.all([
      ingestPayload(payload("alice"), { mailer }),
      ingestPayload(payload("bob"), { mailer }),
    ]);
    expect(a.credit).toEqual({ kind: "code", code: "GB-001" });
    expect(b.credit).toEqual({ kind: "code", code: "GB-002" });
    expect(snapshot().checkedIn).toBe(2);
    expect(Object.keys(getBoard().creditEmails).sort()).toEqual(["alice@example.com", "bob@example.com"]);
  });

  it("still counts the guest when the mailer throws", async () => {
    const mailer: Mailer = {
      async send() {
        throw new Error("boom");
      },
    };
    const outcome = await ingestPayload(payload("carol"), { mailer, now: () => 9 });
    expect(outcome.email).toBe("failed");
    expect(snapshot().checkedIn).toBe(1);
    expect(getBoard().creditEmails["carol@example.com"]).toEqual({ status: "failed", at: 9, error: "boom" });
  });
});
