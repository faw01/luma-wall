import { ingestWebhook } from "./ingest";
import { parseLumaWebhook } from "./luma";
import { WAITING_PROMPT, type BoardState } from "./types";
export function reconcileGuests(previous: BoardState, guests: unknown[]): BoardState {
  const active = guests.flatMap((guest) => {
    const payload = { type: "guest.updated", data: guest };
    const parsed = parseLumaWebhook(payload);
    return parsed.kind === "guest" && parsed.guest.checkedInAt !== null ? [{ payload, at: parsed.guest.checkedInAt }] : [];
  }).sort((a, b) => a.at - b.at);
  let state: BoardState = { ...previous, checkIns: [], lastPrompt: WAITING_PROMPT };
  for (const { payload } of active) state = ingestWebhook(state, payload).state;
  return state;
}
