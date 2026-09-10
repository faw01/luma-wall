import { existsSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { readLedger } from "../src/server/hostedStore";
import { refreshCreditStatuses } from "../src/server/hostedCreditStatus";
import { creditReport } from "../src/domain/creditReport";

async function main() {
  process.loadEnvFile(".env.local");
  const destination = process.argv[2];
  if (!destination || existsSync(destination)) throw new Error("Provide a new private output CSV path.");
  const { board } = await readLedger();
  let pending = [...new Set([...Object.values(board.creditByEmail), ...board.unusedCodes])];
  const attempts = new Map<string, number>();
  const unresolved = new Set<string>();
  const deadline = Date.now() + 15 * 60_000;
  while (pending.length && Date.now() < deadline) {
    const result = await refreshCreditStatuses({ codes: pending });
    pending = pending.filter((code) => !result.completedCodes.includes(code));
    for (const code of result.completedCodes) {
      const count = (attempts.get(code) ?? 0) + 1;
      attempts.set(code, count);
      if (result.unknownCodes.includes(code)) {
        unresolved.add(code);
        if (count < 3) pending.push(code);
      } else unresolved.delete(code);
    }
    if (result.checked) console.info(`Checked ${result.checked} codes; ${pending.length} remaining.`);
    if (result.rateLimited || !result.checked) await delay(5_000);
  }
  const current = await readLedger();
  writeFileSync(destination, creditReport(current.board), { mode: 0o600, flag: "wx" });
  const counts = { available: 0, redeemed: 0, unavailable: 0, unknown: 0 };
  for (const record of Object.values(current.board.creditStatuses)) {
    counts[record.latest.kind === "confirmed" ? record.latest.observation.status : "unknown"]++;
  }
  console.info(JSON.stringify({ ...counts, unchecked: pending.length, assigned: Object.keys(current.board.creditByEmail).length }));
  if (unresolved.size || pending.length) process.exitCode = 2;
}
main().catch(() => { console.error("Credit audit did not complete. Existing records remain saved; retry with a new private output path."); process.exitCode = 1; });
