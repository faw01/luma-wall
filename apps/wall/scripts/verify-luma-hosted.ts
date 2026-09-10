import { syncHostedLuma } from "../server/hosted-luma";
import { readLedger } from "../server/hosted-store";

async function main() {
  process.loadEnvFile(".env.local");
  const result = await syncHostedLuma();
  const ledger = await readLedger();
  console.info(
    JSON.stringify({
      ...result,
      checkedIn: ledger.board.checkIns.length,
      emailsSent: Object.values(ledger.board.creditEmails).filter(
        (record) => record.status === "sent"
      ).length,
      lastSyncAt: ledger.lastSyncAt,
      unusedCodes: ledger.board.unusedCodes.length,
    })
  );
}
main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Hosted Luma verification failed"
  );
  process.exitCode = 1;
});
