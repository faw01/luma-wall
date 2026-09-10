import { expect, it, vi } from "vitest";
import { emptyBoard } from "@/domain/checkin";
import { boardEvents } from "./boardStream";
import { claimLumaSession, releaseLuma } from "./hostedLuma";
import { openLuma } from "./lumaConnection";

vi.mock("server-only", () => ({}));
vi.mock("./hostedLuma", () => ({
  claimLumaSession: vi.fn(), releaseLuma: vi.fn(),
  heartbeatLuma: vi.fn(), saveRoster: vi.fn(),
}));
vi.mock("./lumaConnection", () => ({ openLuma: vi.fn() }));

it("releases the Luma lease if the viewer closes after the first snapshot", async () => {
  vi.mocked(claimLumaSession).mockResolvedValue({ owner: "test-owner", ledger: {
    version: 1, eventId: "test-event", board: emptyBoard(),
    nextSyncAt: 0, syncRetryAt: 0, lastSyncAt: null, rosterCount: 0,
    syncLease: { owner: "test-owner", until: Date.now() + 90_000 },
    creditAudit: { lease: null, retryAt: 0 },
    connection: { client: { client_id: "test-client" }, tokens: { access_token: "test-token", token_type: "Bearer" } },
  } });
  const events = boardEvents(new AbortController().signal);
  expect(await events.next()).toMatchObject({ value: { type: "snapshot", data: { checkedIn: 0 } } });
  await events.return(undefined);
  expect(releaseLuma).toHaveBeenCalledWith("test-owner", false);
  expect(openLuma).not.toHaveBeenCalled();
});
