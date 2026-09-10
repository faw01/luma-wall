import { ingestWebhook } from "./ingest";
import { parseLumaWebhook } from "./luma";
import { type BoardState, WAITING_PROMPT } from "./types";
export function reconcileGuests(
  previous: BoardState,
  guests: unknown[]
): BoardState {
  const active = guests
    .flatMap((guest) => {
      const payload = { data: guest, type: "guest.updated" };
      const parsed = parseLumaWebhook(payload);
      return parsed.kind === "guest" && parsed.guest.checkedInAt !== null
        ? [{ at: parsed.guest.checkedInAt, payload }]
        : [];
    })
    .sort((a, b) => a.at - b.at);
  let state: BoardState = {
    ...previous,
    checkIns: [],
    lastPrompt: WAITING_PROMPT,
  };
  for (const { payload } of active) {
    ({ state } = ingestWebhook(state, payload));
  }
  return state;
}
