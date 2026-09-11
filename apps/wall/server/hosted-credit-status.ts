import "server-only";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type { CreditCheck } from "@repo/checkin/board";
import { recordCreditCheck } from "@repo/checkin/credits";
import { checkCursorCredit } from "./cursor-credit-status";
import { updateLedger } from "./hosted-store";

export async function refreshCreditStatuses(options: {
  codes: readonly string[];
  signal?: AbortSignal;
}) {
  const owner = randomUUID();
  const codes = await updateLedger<string[]>((value) => {
    const now = Date.now();
    if (
      value.creditAudit.retryAt > now ||
      (value.creditAudit.lease && value.creditAudit.lease.until > now)
    ) {
      return { changed: false, result: [], value };
    }
    const known = new Set([
      ...Object.values(value.board.creditByEmail),
      ...value.board.unusedCodes,
    ]);
    const pending = [...new Set(options.codes)].filter((code) =>
      known.has(code)
    );
    const batch = pending.slice(0, 30);
    if (!batch.length) {
      return { changed: false, result: batch, value };
    }
    value.creditAudit.lease = { owner, until: now + 90_000 };
    return { changed: true, result: batch, value };
  });
  if (!codes.length) {
    return {
      checked: 0,
      completedCodes: codes,
      rateLimited: false,
      unknownCodes: codes,
    };
  }
  const deadline = AbortSignal.timeout(35_000);
  const signal = options.signal
    ? AbortSignal.any([options.signal, deadline])
    : deadline;
  const results: Array<{ code: string; check: CreditCheck }> = [];
  let cursor = 0;
  let rateLimited = false;
  async function worker() {
    while (cursor < codes.length && !signal.aborted && !rateLimited) {
      const code = codes[cursor];
      cursor += 1;
      // biome-ignore lint/performance/noAwaitInLoops: provider calls are rate limited, so each worker checks one code at a time and waits out its own delay.
      const result = await checkCursorCredit(code, signal);
      results.push({ check: result.check, code });
      rateLimited ||= result.rateLimited;
      await delay(600, undefined, { signal }).catch(() => undefined);
    }
  }
  await Promise.all([worker(), worker()]);
  await updateLedger((value) => {
    if (value.creditAudit.lease?.owner !== owner) {
      return { changed: false, result: undefined, value };
    }
    for (const { code, check } of results) {
      value.board.creditStatuses[code] = recordCreditCheck(
        value.board.creditStatuses[code],
        check
      );
    }
    value.creditAudit.lease = null;
    if (rateLimited) {
      value.creditAudit.retryAt = Date.now() + 60_000;
    }
    return { changed: true, result: undefined, value };
  });
  return {
    checked: results.length,
    completedCodes: results.map(({ code }) => code),
    rateLimited,
    unknownCodes: results
      .filter(({ check }) => check.kind === "unknown")
      .map(({ code }) => code),
  };
}
