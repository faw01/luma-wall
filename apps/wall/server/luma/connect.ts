import "server-only";
import type { Ledger } from "@repo/ledger/ledger";
import { openLuma } from "@repo/luma/reader";
import { ledger } from "../ledger";

/** Read the event as the lease owner; tokens Luma refreshes go back into the ledger under that lease. */
export function connectLuma(
  owner: string,
  current: Ledger,
  signal: AbortSignal
) {
  return openLuma({
    connection: current.connection,
    eventId: current.eventId,
    saveTokens: (tokens) => ledger().saveTokens(owner, tokens),
    signal,
  });
}
