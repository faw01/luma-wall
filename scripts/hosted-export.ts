import { writeFileSync } from "node:fs";
import { readLedger } from "../src/server/hostedStore";
import { creditReport } from "../src/domain/creditReport";
async function main() {
  process.loadEnvFile(".env.local");
  const destination = process.argv[2];
  if (!destination) throw new Error("Provide a private output CSV path.");
  const { board } = await readLedger();
  writeFileSync(destination, creditReport(board), { mode: 0o600, flag: "wx" });
  console.info("Exported code assignments, attendance, delivery and redemption status to the private CSV.");
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Export failed"); process.exitCode = 1; });
