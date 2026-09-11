import { emptyBoard } from "@repo/checkin/board";
import { expect, it, vi } from "vitest";
import { boardEvents } from "./board-stream";
import { ledger } from "./ledger";
import { openLuma } from "./luma-connection";

vi.mock("server-only", () => ({}));
const handle = {
  claimSyncLease: vi.fn(),
  heartbeat: vi.fn(),
  releaseSyncLease: vi.fn(),
  saveRoster: vi.fn(),
};
vi.mock("./ledger", () => ({ ledger: () => handle }));
vi.mock("./luma-connection", () => ({ openLuma: vi.fn() }));

it("releases the Luma lease if the viewer closes after the first snapshot", async () => {
  handle.claimSyncLease.mockResolvedValue({
    ledger: {
      board: emptyBoard(),
      connection: {
        client: { client_id: "test-client" },
        tokens: { access_token: "test-token", token_type: "Bearer" },
      },
      creditAudit: { lease: null, retryAt: 0 },
      eventId: "test-event",
      lastSyncAt: null,
      nextSyncAt: 0,
      rosterCount: 0,
      syncLease: { owner: "test-owner", until: Date.now() + 90_000 },
      syncRetryAt: 0,
      version: 1,
    },
    owner: "test-owner",
  });
  const events = boardEvents(new AbortController().signal);
  expect(await events.next()).toMatchObject({
    value: { data: { checkedIn: 0 }, type: "snapshot" },
  });
  await events.return(undefined);
  expect(ledger().releaseSyncLease).toHaveBeenCalledWith("test-owner", false);
  expect(openLuma).not.toHaveBeenCalled();
});
