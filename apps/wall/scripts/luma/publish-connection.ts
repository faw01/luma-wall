import { readFileSync } from "node:fs";
import { ledgerSchema } from "@repo/ledger/ledger";
import { ledger } from "../../server/ledger";

async function main() {
  process.loadEnvFile(".env.local");
  const connection = ledgerSchema.shape.connection.parse(
    JSON.parse(readFileSync("data/luma-oauth.json", "utf8"))
  );
  await ledger().update((value) => {
    if (value.syncLease && value.syncLease.until > Date.now()) {
      throw new Error(
        "Luma is syncing. Close the wall and retry in three minutes."
      );
    }
    value.connection = connection;
    value.nextSyncAt = 0;
    value.syncRetryAt = 0;
    return { changed: true, result: undefined, value };
  });
  console.info(
    "Published the Luma connection. Credits and arrivals were preserved."
  );
}
main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Connection update failed"
  );
  process.exitCode = 1;
});
