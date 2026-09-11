import { syncHostedLuma } from "../server/hosted-luma";
import { ledger } from "../server/ledger";

async function main() {
  process.loadEnvFile(".env.local");
  const result = await syncHostedLuma();
  const current = await ledger().read();
  console.info(
    JSON.stringify({
      ...result,
      checkedIn: current.board.checkIns.length,
      emailsSent: Object.values(current.board.creditEmails).filter(
        (record) => record.status === "sent"
      ).length,
      lastSyncAt: current.lastSyncAt,
      unusedCodes: current.board.unusedCodes.length,
    })
  );
}
main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Hosted Luma verification failed"
  );
  process.exitCode = 1;
});
