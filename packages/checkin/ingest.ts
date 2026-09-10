import { applyCheckIn } from "./checkin";
import { assignUnusedCode } from "./credits";
import { parseLumaWebhook } from "./luma";
import type { BoardState, CheckInEffect, CreditResult } from "./types";

export type IngestResult = {
  state: BoardState;
  effect: CheckInEffect;
  credit: CreditResult | null;
};

export function ingestWebhook(
  state: BoardState,
  payload: unknown
): IngestResult {
  const parsed = parseLumaWebhook(payload);
  if (parsed.kind === "ignored") {
    return {
      credit: null,
      effect: { kind: "ignored", reason: parsed.reason },
      state,
    };
  }

  const applied = applyCheckIn(state, parsed.guest);
  if (
    applied.effect.kind !== "checkedIn" ||
    parsed.guest.email.trim().length === 0
  ) {
    return { credit: null, effect: applied.effect, state: applied.state };
  }

  const credit = assignUnusedCode(applied.state, parsed.guest.email);
  return {
    credit: credit.result,
    effect: applied.effect,
    state: credit.state,
  };
}
