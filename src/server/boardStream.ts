import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import type { BoardSnapshot } from "@/domain/boardSnapshot";
import { claimLumaSession, heartbeatLuma, releaseLuma, saveRoster } from "./hostedLuma";
import { deliverHostedCredits, snapshotOf } from "./hostedStore";
import { openLuma } from "./lumaConnection";
import { mailConfiguration } from "./mailer";
import { creditEmailDeliveryEnabled } from "./config";
export type BoardEvent = { type: "snapshot"; data: BoardSnapshot } | { type: "heartbeat"; data: { at: number } } | { type: "connection"; data: { ok: false } };
export async function* boardEvents(signal: AbortSignal): AsyncGenerator<BoardEvent> {
  const deadline = Date.now() + 110_000;
  while (!signal.aborted && Date.now() < deadline) {
    const claim = await claimLumaSession(true);
    if (!claim.owner) {
      yield { type: "snapshot", data: snapshotOf(claim.ledger) };
      yield { type: "heartbeat", data: { at: claim.ledger.lastSyncAt ?? 0 } };
      await delay(3_000, undefined, { signal });
      continue;
    }
    let client: Awaited<ReturnType<typeof openLuma>> | undefined;
    let failed = false;
    let mailTask: Promise<void> | null = null;
    let nextMailAt = 0;
    try {
      yield { type: "snapshot", data: snapshotOf(claim.ledger) };
      const canMail = creditEmailDeliveryEnabled() && mailConfiguration().provider !== "none";
      client = await openLuma(claim.owner, claim.ledger, signal);
      let ledger = claim.ledger;
      let fingerprint = "";
      let lastRoster = 0;
      while (!signal.aborted && Date.now() < deadline) {
        const started = Date.now();
        const current = await client.fingerprint();
        if (started - (ledger.lastSyncAt ?? 0) >= 30_000) ledger = await heartbeatLuma(claim.owner);
        if ((current !== fingerprint && started - lastRoster >= 3_000) || started - lastRoster >= 15_000) {
          ledger = await saveRoster(claim.owner, await client.guests());
          lastRoster = Date.now(); fingerprint = current;
          yield { type: "snapshot", data: snapshotOf({ ...ledger, lastSyncAt: Date.now() }) };
        }
        yield { type: "heartbeat", data: { at: Date.now() } };
        if (canMail && !mailTask && Date.now() >= nextMailAt) {
          nextMailAt = Date.now() + 15_000;
          mailTask = deliverHostedCredits().catch(() => undefined).finally(() => { mailTask = null; });
        }
        await delay(Math.max(0, 1_000 - (Date.now() - started)), undefined, { signal });
      }
    } catch {
      if (!signal.aborted) { failed = true; yield { type: "connection", data: { ok: false } }; }
    } finally {
      await mailTask;
      await client?.close().catch(() => undefined);
      await releaseLuma(claim.owner, failed);
    }
  }
}
