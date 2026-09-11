import "server-only";
import { randomUUID } from "node:crypto";
import type { LumaReader } from "@repo/luma/reader";
import { ledger } from "../ledger";
import { connectLuma } from "./connect";

export async function syncHostedLuma() {
  const claim = await ledger().claimSyncLease(randomUUID());
  if (!claim.owner) {
    return { synced: false };
  }
  let client: LumaReader | undefined;
  let failed = false;
  try {
    client = await connectLuma(
      claim.owner,
      claim.ledger,
      AbortSignal.timeout(60_000)
    );
    const guests = await client.guests();
    const before = claim.ledger.board.checkIns.length;
    const current = await ledger().saveRoster(claim.owner, guests);
    return {
      applied: current.board.checkIns.length - before,
      checkedIn: current.board.checkIns.length,
      guests: guests.length,
      synced: true,
    };
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    await client?.close().catch(() => undefined);
    await ledger().releaseSyncLease(claim.owner, failed);
  }
}
