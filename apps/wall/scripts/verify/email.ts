import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { emptyBoard } from "@repo/checkin/board";
import { ledgerPath, ledgerSchema } from "@repo/ledger/ledger";
import { smtpMailer } from "@repo/mail/mailer";
import { del, put } from "@vercel/blob";
import nodemailer from "nodemailer";
import { renderCreditEmail } from "../../emails/credits";
import { EVENT } from "../../server/config";
import { deliverHostedCredits } from "../../server/credits/delivery";
import { ledger, ledgerNamespace } from "../../server/ledger";

async function main() {
  process.loadEnvFile(".env.local");
  const [, , destination] = process.argv;
  if (!destination) {
    throw new Error(
      "Provide a private directory for the test inbox credentials."
    );
  }
  const account = await nodemailer.createTestAccount();
  assert.equal(account.smtp.host, "smtp.ethereal.email");
  const transport = nodemailer.createTransport({
    auth: { pass: account.pass, user: account.user },
    connectionTimeout: 8000,
    disableFileAccess: true,
    disableUrlAccess: true,
    greetingTimeout: 8000,
    host: account.smtp.host,
    port: account.smtp.port,
    requireTLS: true,
    secure: account.smtp.secure,
    socketTimeout: 15_000,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  });
  const testMailer = smtpMailer({
    from: `Grok Bot Credits <${account.user}>`,
    transport,
  });
  process.env.CREDIT_REDEEM_URL =
    "https://example.com/demo-not-redeemable?code={code}";
  process.env.BOARD_BLOB_PREFIX = `email-test-${randomUUID()}`;
  await mkdir(destination, { mode: 0o700, recursive: true });
  await writeFile(
    path.join(destination, "inbox.json"),
    JSON.stringify(account),
    { flag: "wx", mode: 0o600 }
  );
  await transport.verify();

  const owner = randomUUID();
  const fakeCode = "DEMO-NOT-A-REAL-CREDIT";
  const fixture = ledgerSchema.parse({
    board: emptyBoard({ unusedCodes: [fakeCode, "DEMO-SPARE"] }),
    connection: {
      client: { client_id: "test-client" },
      tokens: { access_token: "test-token", token_type: "Bearer" },
    },
    eventId: "test-event",
    lastSyncAt: null,
    nextSyncAt: 0,
    rosterCount: 0,
    syncLease: { owner, until: Date.now() + 300_000 },
    syncRetryAt: 0,
    version: 1,
  });
  const blobPath = ledgerPath(ledgerNamespace());
  assert.ok(blobPath.startsWith("email-test-"));
  await put(blobPath, JSON.stringify(fixture), {
    access: "private",
    addRandomSuffix: false,
    contentType: "application/json",
  });
  try {
    const guest = {
      event_tickets: [{ checked_in_at: new Date().toISOString() }],
      id: "sample-guest",
      user_email: account.user,
      user_name: "Sample Guest",
    };
    await ledger().saveRoster(owner, [guest]);
    process.env.CREDIT_EMAIL_ENABLED = "false";
    await deliverHostedCredits(testMailer);
    assert.deepEqual(
      (await ledger().read()).board.creditEmails,
      {},
      "Connecting SMTP must not enable attendee delivery"
    );
    process.env.CREDIT_EMAIL_ENABLED = "true";
    await deliverHostedCredits(testMailer);
    const first = await ledger().read();
    const receipt = first.board.creditEmails[account.user];
    assert.equal(receipt?.status, "sent", "SMTP must accept the test message");
    assert.equal(first.board.creditByEmail[account.user], fakeCode);
    await deliverHostedCredits(testMailer);
    await ledger().saveRoster(owner, [
      { ...guest, event_tickets: [{ checked_in_at: null }] },
    ]);
    assert.equal((await ledger().read()).board.checkIns.length, 0);
    await ledger().saveRoster(owner, [guest]);
    await deliverHostedCredits(testMailer);
    const final = await ledger().read();
    assert.deepEqual(final.board.creditEmails[account.user], receipt);
    assert.equal(final.board.creditByEmail[account.user], fakeCode);
    assert.deepEqual(final.board.unusedCodes, ["DEMO-SPARE"]);
    const email = await renderCreditEmail({
      code: fakeCode,
      eventName: EVENT.name,
      firstName: "Sample",
      redeemUrl: `https://example.com/demo-not-redeemable?code=${fakeCode}`,
    });
    await writeFile(path.join(destination, "email.html"), email.html, {
      flag: "wx",
      mode: 0o600,
    });
    await writeFile(
      path.join(destination, "result.json"),
      JSON.stringify(
        {
          accepted: true,
          duplicateSuppressed: true,
          messageId: receipt.id,
          realInboxDelivery: false,
          recheckReusesCredit: true,
          recipient: account.user,
        },
        null,
        2
      ),
      { flag: "wx", mode: 0o600 }
    );
    console.info(
      "PASS: test check-in assigned one fake credit; SMTP accepted one message; repeated delivery and re-check-in preserved the original send receipt and credit."
    );
    console.info(
      `Captured message is in the disposable Ethereal inbox. Private test details: ${destination}`
    );
  } finally {
    await del(blobPath);
  }
}
main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Email verification failed"
  );
  process.exitCode = 1;
});
