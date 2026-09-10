import { writeFileSync } from "node:fs";
import { creditReport } from "@repo/checkin/credit-report";
import { readLedger } from "../server/hosted-store";

async function main() {
  process.loadEnvFile(".env.local");
  const [, , destination] = process.argv;
  if (!destination) {
    throw new Error("Provide a private output CSV path.");
  }
  const { board } = await readLedger();
  writeFileSync(destination, creditReport(board), { flag: "wx", mode: 0o600 });
  console.info(
    "Exported code assignments, attendance, delivery and redemption status to the private CSV."
  );
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Export failed");
  process.exitCode = 1;
});
