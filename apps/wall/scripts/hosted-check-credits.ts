import { existsSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { creditReport } from "@repo/checkin/credit-report";
import { refreshCreditStatuses } from "../server/hosted-credit-status";
import { readLedger } from "../server/hosted-store";

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: sequential polling, retry bookkeeping, and summary reporting for one operator command; splitting it would scatter state across files for no behavior gain.
async function main() {
  process.loadEnvFile(".env.local");
  const [, , destination] = process.argv;
  if (!destination || existsSync(destination)) {
    throw new Error("Provide a new private output CSV path.");
  }
  const { board } = await readLedger();
  let pending = [
    ...new Set([...Object.values(board.creditByEmail), ...board.unusedCodes]),
  ];
  const attempts = new Map<string, number>();
  const unresolved = new Set<string>();
  const deadline = Date.now() + 15 * 60_000;
  while (pending.length && Date.now() < deadline) {
    // biome-ignore lint/performance/noAwaitInLoops: each pass must observe the previous batch's Luma-rate-limited results before deciding what to retry next.
    const result = await refreshCreditStatuses({ codes: pending });
    pending = pending.filter((code) => !result.completedCodes.includes(code));
    for (const code of result.completedCodes) {
      const count = (attempts.get(code) ?? 0) + 1;
      attempts.set(code, count);
      if (result.unknownCodes.includes(code)) {
        unresolved.add(code);
        if (count < 3) {
          pending.push(code);
        }
      } else {
        unresolved.delete(code);
      }
    }
    if (result.checked) {
      console.info(
        `Checked ${result.checked} codes; ${pending.length} remaining.`
      );
    }
    if (result.rateLimited || !result.checked) {
      await delay(5000);
    }
  }
  const current = await readLedger();
  writeFileSync(destination, creditReport(current.board), {
    flag: "wx",
    mode: 0o600,
  });
  const counts = { available: 0, redeemed: 0, unavailable: 0, unknown: 0 };
  for (const record of Object.values(current.board.creditStatuses)) {
    counts[
      record.latest.kind === "confirmed"
        ? record.latest.observation.status
        : "unknown"
    ] += 1;
  }
  console.info(
    JSON.stringify({
      ...counts,
      assigned: Object.keys(current.board.creditByEmail).length,
      unchecked: pending.length,
    })
  );
  if (unresolved.size || pending.length) {
    process.exitCode = 2;
  }
}
main().catch(() => {
  console.error(
    "Credit audit did not complete. Existing records remain saved; retry with a new private output path."
  );
  process.exitCode = 1;
});
