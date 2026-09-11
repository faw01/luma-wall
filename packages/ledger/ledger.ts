import {
  OAuthClientInformationSchema,
  OAuthTokensSchema,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { boardSchema } from "@repo/checkin/board";
import { reconcileGuests } from "@repo/checkin/luma";
import { z } from "zod";
import type { Change, JsonStore } from "./store";

const leaseSchema = z.object({ owner: z.string(), until: z.number() });

/** Everything the event keeps between requests: the board, the Luma connection, and who holds which lease. */
export const ledgerSchema = z.object({
  board: boardSchema,
  connection: z.object({
    client: OAuthClientInformationSchema,
    tokens: OAuthTokensSchema,
  }),
  creditAudit: z
    .object({ lease: leaseSchema.nullable(), retryAt: z.number() })
    .default({ lease: null, retryAt: 0 }),
  eventId: z.string().min(1),
  lastSyncAt: z.number().nullable(),
  nextSyncAt: z.number(),
  rosterCount: z.number().int().nonnegative(),
  syncLease: leaseSchema.nullable(),
  syncRetryAt: z.number().default(0),
  version: z.literal(1),
});
export type Ledger = z.infer<typeof ledgerSchema>;
export type LumaTokens = Ledger["connection"]["tokens"];

const LEDGER_NAMESPACE = /^[a-z0-9-]+$/;

export function ledgerPath(namespace: string): string {
  if (!LEDGER_NAMESPACE.test(namespace)) {
    throw new Error("Invalid ledger namespace.");
  }
  return `${namespace}/ledger.json`;
}

export const LEASE_MS = 90_000;

function assertLease(value: Ledger, owner: string) {
  if (value.syncLease?.owner !== owner || value.syncLease.until <= Date.now()) {
    throw new Error("Luma lease expired.");
  }
}

/**
 * The ledger as one value behind one handle. Every write goes through the
 * store's compare-and-set, and the roster sync is guarded by a lease so only
 * one process talks to Luma at a time.
 */
export function openLedger(store: JsonStore, path: string) {
  const update = <R>(change: Change<Ledger, R>) =>
    store.update(path, ledgerSchema, change);
  return {
    claimSyncLease(owner: string, ignoreCadence = false) {
      return update<{ owner: string | null; ledger: Ledger }>((value) => {
        const now = Date.now();
        if (
          value.syncRetryAt > now ||
          (value.syncLease && value.syncLease.until > now) ||
          (!ignoreCadence && value.nextSyncAt > now)
        ) {
          return {
            changed: false,
            result: { ledger: value, owner: null },
            value,
          };
        }
        value.syncLease = { owner, until: now + LEASE_MS };
        value.nextSyncAt = now + 1000;
        return { changed: true, result: { ledger: value, owner }, value };
      });
    },
    heartbeat(owner: string) {
      return update((value) => {
        assertLease(value, owner);
        value.lastSyncAt = Date.now();
        value.syncLease = { owner, until: Date.now() + LEASE_MS };
        return { changed: true, result: value, value };
      });
    },
    read: async () => (await store.read(path, ledgerSchema)).value,
    releaseSyncLease(owner: string, failed: boolean) {
      return update((value) => {
        if (value.syncLease?.owner !== owner) {
          return { changed: false, result: undefined, value };
        }
        value.syncLease = null;
        value.nextSyncAt = Date.now() + 1000;
        value.syncRetryAt = failed ? Date.now() + 60_000 : 0;
        return { changed: true, result: undefined, value };
      });
    },
    saveRoster(owner: string, guests: unknown[]) {
      return update((value) => {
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
    },
    saveTokens(owner: string, tokens: LumaTokens) {
      return update((value) => {
        assertLease(value, owner);
        value.connection.tokens = tokens;
        return { changed: true, result: undefined, value };
      });
    },
    update,
  };
}

export type LedgerHandle = ReturnType<typeof openLedger>;
