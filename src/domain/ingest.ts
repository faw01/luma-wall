import { applyCheckIn } from "./checkin";
import { assignUnusedCode } from "./credits";
import type { BoardState, CheckInEffect, CreditResult } from "./types";
import { parseLumaWebhook } from "./luma";

export type IngestResult = {
  state: BoardState;
  effect: CheckInEffect;
  credit: CreditResult | null;
};

export function ingestWebhook(
  state: BoardState,
  payload: unknown,
): IngestResult {
  const parsed = parseLumaWebhook(payload);
  if (parsed.kind === "ignored") {
    return {
      state,
      effect: { kind: "ignored", reason: parsed.reason },
      credit: null,
    };
  }

  const applied = applyCheckIn(state, parsed.guest);
  if (applied.effect.kind !== "checkedIn" || parsed.guest.email.trim().length === 0) {
    return { state: applied.state, effect: applied.effect, credit: null };
  }

  const credit = assignUnusedCode(applied.state, parsed.guest.email);
  return {
    state: credit.state,
    effect: applied.effect,
    credit: credit.result,
  };
}
