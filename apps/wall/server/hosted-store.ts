import "server-only";
import { createHash } from "node:crypto";
import { boardSnapshot } from "@repo/checkin/snapshot";
import { renderCreditEmail } from "../emails/credits";
import { readJson, updateJson } from "./blob-json";
import { creditEmailDeliveryEnabled, creditRedeemUrl, EVENT } from "./config";
import { type Ledger, ledgerPath, ledgerSchema } from "./hosted-schema";
import { gmailMailer, type Mailer } from "./mailer";

export async function readLedger() {
  return (await readJson(ledgerPath(), ledgerSchema)).value;
}
export function updateLedger<R>(
  change: (value: Ledger) => { value: Ledger; result: R; changed: boolean }
) {
  return updateJson(ledgerPath(), ledgerSchema, change);
}

export async function hostedSnapshot() {
  const ledger = await readLedger();
  return boardSnapshot(ledger.board, ledger.lastSyncAt);
}

export async function deliverHostedCredits(sender?: Mailer) {
  if (!creditEmailDeliveryEnabled()) {
    return;
  }
  const mailer = sender ?? gmailMailer();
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
    const message = await renderCreditEmail({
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
