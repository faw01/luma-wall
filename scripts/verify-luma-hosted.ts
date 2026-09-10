import { syncHostedLuma } from "../src/server/hostedLuma";
import { readLedger } from "../src/server/hostedStore";
async function main() {
  process.loadEnvFile(".env.local");
  const result = await syncHostedLuma();
  const ledger = await readLedger();
  console.info(JSON.stringify({ ...result, checkedIn: ledger.board.checkIns.length, unusedCodes: ledger.board.unusedCodes.length, lastSyncAt: ledger.lastSyncAt, emailsSent: Object.values(ledger.board.creditEmails).filter((record) => record.status === "sent").length }));
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Hosted Luma verification failed"); process.exitCode = 1; });
