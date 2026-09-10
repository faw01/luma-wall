import "server-only";
import { createHash } from "node:crypto";
import type { BoardSnapshot } from "@repo/checkin/board-snapshot";
import { renderCreditEmail } from "@repo/checkin/credit-email";
import { readJson, updateJson } from "./blob-json";
import { creditEmailDeliveryEnabled, creditRedeemUrl, EVENT } from "./config";
import { type Ledger, ledgerPath, ledgerSchema } from "./hosted-schema";
import { mailerFromEnv } from "./mailer";

export async function readLedger() {
  return (await readJson(ledgerPath(), ledgerSchema)).value;
}
export function updateLedger<R>(
  change: (value: Ledger) => { value: Ledger; result: R; changed: boolean }
) {
  return updateJson(ledgerPath(), ledgerSchema, change);
}
export function snapshotOf({ board, lastSyncAt }: Ledger): BoardSnapshot {
  return {
    capacity: board.capacity,
    checkedIn: board.checkIns.length,
    lastGuest: board.checkIns.at(-1)?.firstName ?? null,
    lastPrompt: board.lastPrompt,
    lastSyncAt,
    recent: board.checkIns.map(({ firstName, guestId }) => ({
      name: firstName,
      seed: guestId,
    })),
  };
}

export async function hostedSnapshot() {
  return snapshotOf(await readLedger());
}

export async function deliverHostedCredits() {
  if (!creditEmailDeliveryEnabled()) {
    return;
  }
  const mailer = mailerFromEnv();
  if (!mailer) {
    return;
  }
  const deadline = Date.now() + 35_000;
  for (let count = 0; count < 15 && Date.now() < deadline; count += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: ledger writes are ordered — each pass must claim one guest, send that mail, then record the outcome before the next claim.
    const pending = await updateLedger((value) => {
      const guest = value.board.checkIns.find((entry) => {
        const email = entry.email.trim().toLowerCase();
        const status = value.board.creditEmails[email]?.status;
        return (
          value.board.creditByEmail[email] && (!status || status === "skipped")
        );
      });
      if (!guest) {
        return { changed: false, result: null, value };
      }
      const email = guest.email.trim().toLowerCase();
      const code = value.board.creditByEmail[email];
      const at = Date.now();
      value.board.creditEmails[email] = { at, status: "sending" };
      return {
        changed: true,
        result: { at, code, email, firstName: guest.firstName },
        value,
      };
    });
    if (!pending) {
      return;
    }
    const message = renderCreditEmail({
      code: pending.code,
      eventName: EVENT.name,
      firstName: pending.firstName,
      redeemUrl: creditRedeemUrl(pending.code),
    });
    const result = await mailer.send({
      to: pending.email,
      ...message,
      idempotencyKey: `credit-${createHash("sha256").update(`${pending.email}:${pending.code}`).digest("hex")}`,
    });
    await updateLedger((value) => {
      value.board.creditEmails[pending.email] = result.ok
        ? {
            at: pending.at,
            status: "sent",
            ...(result.id ? { id: result.id } : {}),
          }
        : {
            at: pending.at,
            error: "Delivery failed. Review provider logs before retrying.",
            status: "failed",
          };
      return { changed: true, result: undefined, value };
    });
  }
}
