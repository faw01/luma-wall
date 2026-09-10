import "server-only";
import { randomUUID } from "node:crypto";
import { reconcileGuests } from "@repo/checkin/reconcile";
import type { Ledger } from "./hosted-schema";
import { updateLedger } from "./hosted-store";
import { openLuma } from "./luma-connection";
export const LEASE_MS = 90_000;
export function claimLumaSession(ignoreCadence = false) {
  const owner = randomUUID();
  return updateLedger<{ owner: string | null; ledger: Ledger }>((value) => {
    const now = Date.now();
    if (
      value.syncRetryAt > now ||
      (value.syncLease && value.syncLease.until > now) ||
      (!ignoreCadence && value.nextSyncAt > now)
    ) {
      return { changed: false, result: { ledger: value, owner: null }, value };
    }
    value.syncLease = { owner, until: now + LEASE_MS };
    value.nextSyncAt = now + 1000;
    return { changed: true, result: { ledger: value, owner }, value };
  });
}
export function saveRoster(owner: string, guests: unknown[]) {
  return updateLedger((value) => {
    assertLease(value, owner);
    const next = reconcileGuests(value.board, guests);
    const changed =
      JSON.stringify(next) !== JSON.stringify(value.board) ||
      Date.now() - (value.lastSyncAt ?? 0) >= 30_000;
    value.board = next;
    value.rosterCount = guests.length;
    if (changed) {
      value.lastSyncAt = Date.now();
      value.syncLease = { owner, until: Date.now() + LEASE_MS };
    }
    return { changed, result: value, value };
  });
}
export function heartbeatLuma(owner: string) {
  return updateLedger((value) => {
    assertLease(value, owner);
    value.lastSyncAt = Date.now();
    value.syncLease = { owner, until: Date.now() + LEASE_MS };
    return { changed: true, result: value, value };
  });
}
export function releaseLuma(owner: string, failed: boolean) {
  return updateLedger((value) => {
    if (value.syncLease?.owner !== owner) {
      return { changed: false, result: undefined, value };
    }
    value.syncLease = null;
    value.nextSyncAt = Date.now() + 1000;
    value.syncRetryAt = failed ? Date.now() + 60_000 : 0;
    return { changed: true, result: undefined, value };
  });
}
function assertLease(value: Ledger, owner: string) {
  if (value.syncLease?.owner !== owner || value.syncLease.until <= Date.now()) {
    throw new Error("Luma lease expired.");
  }
}
export async function syncHostedLuma() {
  const claim = await claimLumaSession();
  if (!claim.owner) {
    return { synced: false };
  }
  let client: Awaited<ReturnType<typeof openLuma>> | undefined;
  let failed = false;
  try {
    client = await openLuma(
      claim.owner,
      claim.ledger,
      AbortSignal.timeout(60_000)
    );
    const guests = await client.guests();
    const before = claim.ledger.board.checkIns.length;
    const current = await saveRoster(claim.owner, guests);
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
    await releaseLuma(claim.owner, failed);
  }
}
