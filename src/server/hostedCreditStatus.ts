import "server-only";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { recordCreditCheck, type CreditCheck } from "@/domain/creditStatus";
import { checkCursorCredit } from "./cursorCreditStatus";
import { updateLedger } from "./hostedStore";

export async function refreshCreditStatuses(options: { codes: readonly string[]; signal?: AbortSignal }) {
  const owner = randomUUID();
  const codes = await updateLedger<string[]>((value) => {
    const now = Date.now();
    if (value.creditAudit.retryAt > now || (value.creditAudit.lease && value.creditAudit.lease.until > now)) return { value, result: [], changed: false };
    const known = new Set([...Object.values(value.board.creditByEmail), ...value.board.unusedCodes]);
    const pending = [...new Set(options.codes)].filter((code) => known.has(code));
    const batch = pending.slice(0, 30);
    if (!batch.length) return { value, result: batch, changed: false };
    value.creditAudit.lease = { owner, until: now + 90_000 };
    return { value, result: batch, changed: true };
  });
  if (!codes.length) return { checked: 0, rateLimited: false, completedCodes: codes, unknownCodes: codes };
  const deadline = AbortSignal.timeout(35_000);
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline;
  const results: Array<{ code: string; check: CreditCheck }> = [];
  let cursor = 0;
  let rateLimited = false;
  async function worker() {
    while (cursor < codes.length && !signal.aborted && !rateLimited) {
      const code = codes[cursor++];
      const result = await checkCursorCredit(code, signal);
      results.push({ code, check: result.check });
      rateLimited ||= result.rateLimited;
      await delay(600, undefined, { signal }).catch(() => undefined);
    }
  }
  await Promise.all([worker(), worker()]);
  await updateLedger((value) => {
    if (value.creditAudit.lease?.owner !== owner) return { value, result: undefined, changed: false };
    for (const { code, check } of results) value.board.creditStatuses[code] = recordCreditCheck(value.board.creditStatuses[code], check);
    value.creditAudit.lease = null;
    if (rateLimited) value.creditAudit.retryAt = Date.now() + 60_000;
    return { value, result: undefined, changed: true };
  });
  return { checked: results.length, unknownCodes: results.filter(({ check }) => check.kind === "unknown").map(({ code }) => code), rateLimited, completedCodes: results.map(({ code }) => code) };
}
