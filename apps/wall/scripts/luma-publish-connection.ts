import { readFileSync } from "node:fs";
import { ledgerSchema } from "../server/hosted-schema";
import { updateLedger } from "../server/hosted-store";

async function main() {
  process.loadEnvFile(".env.local");
  const connection = ledgerSchema.shape.connection.parse(
    JSON.parse(readFileSync("data/luma-oauth.json", "utf8"))
  );
  await updateLedger((value) => {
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
