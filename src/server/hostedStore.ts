import "server-only";
import { createHash } from "node:crypto";
import { readJson, updateJson } from "./blobJson";
import { ledgerPath, ledgerSchema, type Ledger } from "./hostedSchema";
import { renderCreditEmail } from "@/domain/creditEmail";
import { EVENT, creditEmailDeliveryEnabled, creditRedeemUrl } from "./config";
import { mailerFromEnv } from "./mailer";
import type { BoardSnapshot } from "@/domain/boardSnapshot";

export async function readLedger() { return (await readJson(ledgerPath(), ledgerSchema)).value; }
export function updateLedger<R>(change: (value: Ledger) => { value: Ledger; result: R; changed: boolean }) {
  return updateJson(ledgerPath(), ledgerSchema, change);
}
export function snapshotOf({ board, lastSyncAt }: Ledger): BoardSnapshot {
  return {
    checkedIn: board.checkIns.length, capacity: board.capacity, lastPrompt: board.lastPrompt,
    lastGuest: board.checkIns.at(-1)?.firstName ?? null,
    recent: board.checkIns.map(({ firstName, guestId }) => ({ name: firstName, seed: guestId })), lastSyncAt,
  };
}

export async function hostedSnapshot() { return snapshotOf(await readLedger()); }

export async function deliverHostedCredits() {
  if (!creditEmailDeliveryEnabled()) return;
  const mailer = mailerFromEnv();
  if (!mailer) return;
  const deadline = Date.now() + 35_000;
  for (let count = 0; count < 15 && Date.now() < deadline; count++) {
    const pending = await updateLedger((value) => {
      const guest = value.board.checkIns.find((entry) => {
        const email = entry.email.trim().toLowerCase();
        const status = value.board.creditEmails[email]?.status;
        return value.board.creditByEmail[email] && (!status || status === "skipped");
      });
      if (!guest) return { value, result: null, changed: false };
      const email = guest.email.trim().toLowerCase();
      const code = value.board.creditByEmail[email];
      const at = Date.now();
      value.board.creditEmails[email] = { status: "sending", at };
      return { value, result: { email, code, firstName: guest.firstName, at }, changed: true };
    });
    if (!pending) return;
    const message = renderCreditEmail({ firstName: pending.firstName, code: pending.code, eventName: EVENT.name, redeemUrl: creditRedeemUrl(pending.code) });
    const result = await mailer.send({ to: pending.email, ...message, idempotencyKey: `credit-${createHash("sha256").update(`${pending.email}:${pending.code}`).digest("hex")}` });
    await updateLedger((value) => {
      value.board.creditEmails[pending.email] = result.ok
        ? { status: "sent", at: pending.at, ...(result.id ? { id: result.id } : {}) }
        : { status: "failed", at: pending.at, error: "Delivery failed. Review provider logs before retrying." };
      return { value, result: undefined, changed: true };
    });
  }
}
