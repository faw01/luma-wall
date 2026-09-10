import { after } from "next/server";
import { mailConfiguration } from "./mailer";
import { sendPendingCreditReceipts } from "./store";

export function deliverCreditsAfterResponse(): "queued" | "skipped" {
  if (mailConfiguration().provider === "none") return "skipped";
  after(async () => { await sendPendingCreditReceipts(); });
  return "queued";
}
