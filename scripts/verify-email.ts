import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { del, put } from "@vercel/blob";
import { emptyBoard } from "../src/domain/checkin";
import { renderCreditEmail } from "../src/domain/creditEmail";
import { EVENT } from "../src/server/config";
import { saveRoster } from "../src/server/hostedLuma";
import { ledgerPath, ledgerSchema } from "../src/server/hostedSchema";
import { deliverHostedCredits, readLedger } from "../src/server/hostedStore";
import { verifySmtp } from "../src/server/mailer";

async function main() {
  process.loadEnvFile(".env.local");
  const destination = process.argv[2];
  if (!destination) throw new Error("Provide a private directory for the test inbox credentials.");
  const account = await nodemailer.createTestAccount();
  assert.equal(account.smtp.host, "smtp.ethereal.email");
  process.env.SMTP_HOST = account.smtp.host;
  process.env.SMTP_PORT = String(account.smtp.port);
  process.env.SMTP_USER = account.user;
  process.env.SMTP_PASSWORD = account.pass;
  process.env.CREDIT_EMAIL_FROM = `Grok Bot Credits <${account.user}>`;
  process.env.CREDIT_REDEEM_URL = "https://example.com/demo-not-redeemable?code={code}";
  process.env.BOARD_BLOB_PREFIX = `email-test-${randomUUID()}`;
  await mkdir(destination, { recursive: true, mode: 0o700 });
  await writeFile(path.join(destination, "inbox.json"), JSON.stringify(account), { mode: 0o600, flag: "wx" });
  await verifySmtp();

  const owner = randomUUID();
  const fakeCode = "DEMO-NOT-A-REAL-CREDIT";
  const fixture = ledgerSchema.parse({
    version: 1, eventId: "test-event", board: emptyBoard({ unusedCodes: [fakeCode, "DEMO-SPARE"] }),
    nextSyncAt: 0, syncRetryAt: 0, lastSyncAt: null, rosterCount: 0,
    syncLease: { owner, until: Date.now() + 300_000 },
    connection: { client: { client_id: "test-client" }, tokens: { access_token: "test-token", token_type: "Bearer" } },
  });
  const blobPath = ledgerPath();
  assert.ok(blobPath.startsWith("email-test-"));
  await put(blobPath, JSON.stringify(fixture), { access: "private", addRandomSuffix: false, contentType: "application/json" });
  try {
    const guest = { id: "sample-guest", user_name: "Sample Guest", user_email: account.user, event_tickets: [{ checked_in_at: new Date().toISOString() }] };
    await saveRoster(owner, [guest]);
    process.env.CREDIT_EMAIL_ENABLED = "false";
    await deliverHostedCredits();
    assert.deepEqual((await readLedger()).board.creditEmails, {}, "Connecting SMTP must not enable attendee delivery");
    process.env.CREDIT_EMAIL_ENABLED = "true";
    await deliverHostedCredits();
    const first = await readLedger();
    const receipt = first.board.creditEmails[account.user];
    assert.equal(receipt?.status, "sent", "SMTP must accept the test message");
    assert.equal(first.board.creditByEmail[account.user], fakeCode);
    await deliverHostedCredits();
    await saveRoster(owner, [{ ...guest, event_tickets: [{ checked_in_at: null }] }]);
    assert.equal((await readLedger()).board.checkIns.length, 0);
    await saveRoster(owner, [guest]);
    await deliverHostedCredits();
    const final = await readLedger();
    assert.deepEqual(final.board.creditEmails[account.user], receipt);
    assert.equal(final.board.creditByEmail[account.user], fakeCode);
    assert.deepEqual(final.board.unusedCodes, ["DEMO-SPARE"]);
    const email = renderCreditEmail({ firstName: "Sample", code: fakeCode, eventName: EVENT.name, redeemUrl: `https://example.com/demo-not-redeemable?code=${fakeCode}` });
    await writeFile(path.join(destination, "email.html"), email.html, { mode: 0o600, flag: "wx" });
    await writeFile(path.join(destination, "result.json"), JSON.stringify({
      accepted: true, recipient: account.user, messageId: receipt.id,
      duplicateSuppressed: true, recheckReusesCredit: true, realInboxDelivery: false,
    }, null, 2), { mode: 0o600, flag: "wx" });
    console.info("PASS: test check-in assigned one fake credit; SMTP accepted one message; repeated delivery and re-check-in preserved the original send receipt and credit.");
    console.info(`Captured message is in the disposable Ethereal inbox. Private test details: ${destination}`);
  } finally { await del(blobPath); }
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Email verification failed");
  process.exitCode = 1;
});
