import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyBoard } from "@/domain/checkin";
import { getBoard, ingestPayload, resetStore, sendCreditReceipt, sendPendingCreditReceipts, snapshot } from "./store";
import { syncLumaGuests } from "./lumaSync";

function arrived(id: string, email = `${id}@example.com`) {
  return { type: "guest.updated", data: { id, user_name: id, user_email: email, event_tickets: [{ checked_in_at: "2026-09-19T06:00:00Z" }] } };
}

describe("automatic credit delivery", () => {
  beforeEach(() => {
    const dir = mkdtempSync(path.join(tmpdir(), "luma-auto-"));
    vi.stubEnv("BOARD_DATA_FILE", path.join(dir, "board.json"));
    vi.stubEnv("LUMA_GUESTS_FILE", path.join(dir, "guests.json"));
    vi.stubEnv("LUMA_SYNC_STATUS_FILE", path.join(dir, "sync.json"));
    vi.stubEnv("LUMA_EVENT_ID", "evt-test");
    resetStore(emptyBoard({ unusedCodes: ["TEST-1", "TEST-2"] }));
  });

  it("counts an email once even when Luma delivers different guest IDs", async () => {
    await Promise.all([ingestPayload(arrived("a", "ALICE@example.com"), { mailer: null }), ingestPayload(arrived("b", "alice@example.com"), { mailer: null })]);
    expect(snapshot().checkedIn).toBe(1);
    expect(getBoard().unusedCodes).toEqual(["TEST-2"]);
    expect(JSON.stringify(snapshot())).not.toContain("example.com");
    expect(JSON.stringify(snapshot())).not.toContain("TEST-1");
  });

  it("persists the assignment before slow email and preserves newer arrivals after failure", async () => {
    await ingestPayload(arrived("alice"), { mailer: null });
    let finish: (result: { ok: false; error: string }) => void = () => { throw new Error("Mail not started"); };
    let started: () => void = () => {};
    const ready = new Promise<void>((resolve) => { started = resolve; });
    const sending = sendCreditReceipt("alice", { mailer: { send: async () => {
      expect(JSON.parse(readFileSync(process.env.BOARD_DATA_FILE ?? "", "utf8")).creditByEmail["alice@example.com"]).toBe("TEST-1");
      return new Promise((resolve) => { finish = resolve; started(); });
    } } });
    await ready;
    await ingestPayload(arrived("bob"), { mailer: null });
    expect(snapshot().checkedIn).toBe(2);
    finish({ ok: false, error: "temporary error" });
    expect(await sending).toBe("failed");
    expect(snapshot().checkedIn).toBe(2);
    const send = vi.fn(async () => ({ ok: true as const, id: "msg-test" }));
    await sendCreditReceipt("alice", { mailer: { send } });
    await sendCreditReceipt("alice", { mailer: { send } });
    expect(send).toHaveBeenCalledTimes(1);
    expect(getBoard().creditByEmail["alice@example.com"]).toBe("TEST-1");
  });

  it("emails a new MCP check-in automatically, without any guest interaction", async () => {
    const guest = { id: "alice", name: "Alice", email: "alice@example.com", checkedInAt: null };
    await syncLumaGuests({ eventId: "evt-test", guests: [guest] });
    expect(snapshot().checkedIn).toBe(0);
    const arrived = { eventId: "evt-test", guests: [{ ...guest, checkedInAt: "2026-09-19T06:00:00Z" }] };
    expect(await syncLumaGuests(arrived)).toMatchObject({ applied: 1 });
    const send = vi.fn(async () => ({ ok: true as const, id: "msg-auto" }));
    await sendPendingCreditReceipts({ mailer: { send } });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: guest.email, text: expect.stringContaining("TEST-1") }));
    expect(await syncLumaGuests(arrived)).toMatchObject({ applied: 0 });
    await sendPendingCreditReceipts({ mailer: { send } });
    expect(send).toHaveBeenCalledTimes(1);
    await expect(syncLumaGuests({ eventId: "evt-other", guests: [guest] })).rejects.toThrow();
  });
});
