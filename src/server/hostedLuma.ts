import "server-only";
import { randomUUID } from "node:crypto";
import { reconcileGuests } from "@/domain/reconcile";
import type { Ledger } from "./hostedSchema";
import { updateLedger } from "./hostedStore";
import { openLuma } from "./lumaConnection";
export const LEASE_MS = 90_000;
export async function claimLumaSession(ignoreCadence = false) {
  const owner = randomUUID();
  return updateLedger<{ owner: string | null; ledger: Ledger }>((value) => {
    const now = Date.now();
    if (value.syncRetryAt > now || (value.syncLease && value.syncLease.until > now) || (!ignoreCadence && value.nextSyncAt > now)) return { value, result: { owner: null, ledger: value }, changed: false };
    value.syncLease = { owner, until: now + LEASE_MS }; value.nextSyncAt = now + 1_000;
    return { value, result: { owner, ledger: value }, changed: true };
  });
}
export async function saveRoster(owner: string, guests: unknown[]) {
  return updateLedger((value) => {
    assertLease(value, owner);
    const next = reconcileGuests(value.board, guests);
    const changed = JSON.stringify(next) !== JSON.stringify(value.board) || Date.now() - (value.lastSyncAt ?? 0) >= 30_000;
    value.board = next; value.rosterCount = guests.length;
    if (changed) { value.lastSyncAt = Date.now(); value.syncLease = { owner, until: Date.now() + LEASE_MS }; }
    return { value, result: value, changed };
  });
}
export async function heartbeatLuma(owner: string) {
  return updateLedger((value) => {
    assertLease(value, owner);
    value.lastSyncAt = Date.now(); value.syncLease = { owner, until: Date.now() + LEASE_MS };
    return { value, result: value, changed: true };
  });
}
export async function releaseLuma(owner: string, failed: boolean) {
  return updateLedger((value) => {
    if (value.syncLease?.owner !== owner) return { value, result: undefined, changed: false };
    value.syncLease = null; value.nextSyncAt = Date.now() + 1_000;
    value.syncRetryAt = failed ? Date.now() + 60_000 : 0;
    return { value, result: undefined, changed: true };
  });
}
function assertLease(value: Ledger, owner: string) {
  if (value.syncLease?.owner !== owner || value.syncLease.until <= Date.now()) throw new Error("Luma lease expired.");
}
export async function syncHostedLuma() {
  const claim = await claimLumaSession();
  if (!claim.owner) return { synced: false };
  let client: Awaited<ReturnType<typeof openLuma>> | undefined;
  let failed = false;
  try {
    client = await openLuma(claim.owner, claim.ledger, AbortSignal.timeout(60_000));
    const guests = await client.guests();
    const before = claim.ledger.board.checkIns.length;
    const current = await saveRoster(claim.owner, guests);
    return { synced: true, guests: guests.length, checkedIn: current.board.checkIns.length, applied: current.board.checkIns.length - before };
  } catch (error) { failed = true; throw error; }
  finally { await client?.close().catch(() => undefined); await releaseLuma(claim.owner, failed); }
}
