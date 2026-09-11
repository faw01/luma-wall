import { emptyBoard } from "@repo/checkin/board";
import { describe, expect, it } from "vitest";
import { LEASE_MS, type Ledger, ledgerPath, openLedger } from "../ledger";
import { memoryStore } from "../store";

function fixture(): Ledger {
  return {
    board: emptyBoard({ unusedCodes: ["GB-001"] }),
    connection: {
      client: { client_id: "test-client" },
      tokens: { access_token: "test-token", token_type: "Bearer" },
    },
    creditAudit: { lease: null, retryAt: 0 },
    eventId: "evt-test",
    lastSyncAt: null,
    nextSyncAt: 0,
    rosterCount: 0,
    syncLease: null,
    syncRetryAt: 0,
    version: 1,
  };
}

const guest = (id: string, checkedInAt: string | null) => ({
  approval_status: "approved",
  event_tickets: [{ checked_in_at: checkedInAt }],
  id,
  user_email: `${id}@example.com`,
  user_name: id,
});

describe("openLedger", () => {
  it("validates the namespace before building a path", () => {
    expect(ledgerPath("production")).toBe("production/ledger.json");
    expect(() => ledgerPath("../etc")).toThrow("Invalid ledger namespace.");
  });

  it("hands the sync lease to one owner at a time", async () => {
    const ledger = openLedger(
      memoryStore({ "t/ledger.json": fixture() }),
      "t/ledger.json"
    );
    const first = await ledger.claimSyncLease("a", true);
    const second = await ledger.claimSyncLease("b", true);
    expect(first.owner).toBe("a");
    expect(second.owner).toBeNull();
    await ledger.releaseSyncLease("a", false);
    expect((await ledger.claimSyncLease("c", true)).owner).toBe("c");
  });

  it("saves a roster only under a live lease and keeps the credit", async () => {
    const ledger = openLedger(
      memoryStore({ "t/ledger.json": fixture() }),
      "t/ledger.json"
    );
    await expect(ledger.saveRoster("nobody", [])).rejects.toThrow(
      "Luma lease expired."
    );
    const { owner } = await ledger.claimSyncLease("a", true);
    expect(owner).toBe("a");
    const after = await ledger.saveRoster("a", [
      guest("g1", "2026-09-03T12:00:00.000Z"),
    ]);
    expect(after.board.checkIns.map((entry) => entry.firstName)).toEqual([
      "g1",
    ]);
    expect(after.board.creditByEmail).toEqual({ "g1@example.com": "GB-001" });
    expect(after.syncLease?.until).toBeGreaterThan(
      Date.now() + LEASE_MS - 1000
    );
    const undone = await ledger.saveRoster("a", [guest("g1", null)]);
    expect(undone.board.checkIns).toEqual([]);
    expect(undone.board.creditByEmail).toEqual({ "g1@example.com": "GB-001" });
  });

  it("stores refreshed tokens for the lease owner only", async () => {
    const ledger = openLedger(
      memoryStore({ "t/ledger.json": fixture() }),
      "t/ledger.json"
    );
    await ledger.claimSyncLease("a", true);
    await ledger.saveTokens("a", {
      access_token: "next",
      token_type: "Bearer",
    });
    expect((await ledger.read()).connection.tokens.access_token).toBe("next");
    await expect(
      ledger.saveTokens("b", { access_token: "x", token_type: "Bearer" })
    ).rejects.toThrow("Luma lease expired.");
  });
});
