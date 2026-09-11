import "server-only";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { type BoardSnapshot, boardSnapshot } from "@repo/checkin/snapshot";
import type { LumaReader } from "@repo/luma/reader";
import { creditEmailDeliveryEnabled } from "../config";
import { deliverHostedCredits } from "../credits/delivery";
import { gmailConfigured } from "../credits/mailer";
import { ledger } from "../ledger";
import { connectLuma } from "../luma/connect";
export type BoardEvent =
  | { type: "snapshot"; data: BoardSnapshot }
  | { type: "heartbeat"; data: { at: number } }
  | { type: "connection"; data: { ok: false } };
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one polling loop; splitting it would hide the lease lifecycle.
export async function* boardEvents(
  signal: AbortSignal
): AsyncGenerator<BoardEvent> {
  const deadline = Date.now() + 110_000;
  while (!signal.aborted && Date.now() < deadline) {
    // biome-ignore lint/performance/noAwaitInLoops: only one lease holder may claim the Luma session at a time, so each attempt waits for the previous one to settle.
    const claim = await ledger().claimSyncLease(randomUUID(), true);
    if (!claim.owner) {
      yield {
        data: boardSnapshot(claim.ledger.board, claim.ledger.lastSyncAt),
        type: "snapshot",
      };
      yield { data: { at: claim.ledger.lastSyncAt ?? 0 }, type: "heartbeat" };
      await delay(3000, undefined, { signal });
      continue;
    }
    let client: LumaReader | undefined;
    let failed = false;
    let mailTask: Promise<void> | null = null;
    let nextMailAt = 0;
    try {
      yield {
        data: boardSnapshot(claim.ledger.board, claim.ledger.lastSyncAt),
        type: "snapshot",
      };
      const canMail = creditEmailDeliveryEnabled() && gmailConfigured();
      client = await connectLuma(claim.owner, claim.ledger, signal);
      let state = claim.ledger;
      let fingerprint = "";
      let lastRoster = 0;
      while (!signal.aborted && Date.now() < deadline) {
        const started = Date.now();
        // biome-ignore lint/performance/noAwaitInLoops: the SSE loop is paced to one poll per second; the reads inside it are deliberately sequential.
        const current = await client.fingerprint();
        if (started - (state.lastSyncAt ?? 0) >= 30_000) {
          state = await ledger().heartbeat(claim.owner);
        }
        if (
          (current !== fingerprint && started - lastRoster >= 3000) ||
          started - lastRoster >= 15_000
        ) {
          state = await ledger().saveRoster(claim.owner, await client.guests());
          lastRoster = Date.now();
          fingerprint = current;
          yield {
            data: boardSnapshot(state.board, Date.now()),
            type: "snapshot",
          };
        }
        yield { data: { at: Date.now() }, type: "heartbeat" };
        if (canMail && !mailTask && Date.now() >= nextMailAt) {
          nextMailAt = Date.now() + 15_000;
          mailTask = deliverHostedCredits()
            .catch(() => undefined)
            .finally(() => {
              mailTask = null;
            });
        }
        await delay(Math.max(0, 1000 - (Date.now() - started)), undefined, {
          signal,
        });
      }
    } catch {
      if (!signal.aborted) {
        failed = true;
        yield { data: { ok: false }, type: "connection" };
      }
    } finally {
      await mailTask;
      await client?.close().catch(() => undefined);
      await ledger().releaseSyncLease(claim.owner, failed);
    }
  }
}
