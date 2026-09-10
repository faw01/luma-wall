import { normalizeEmail } from "./credits";
import {
  type BoardState,
  type CheckInEffect,
  DEFAULT_CAPACITY,
  type ParsedGuest,
  WAITING_PROMPT,
} from "./types";

export function emptyBoard(
  seed: Partial<Pick<BoardState, "capacity" | "unusedCodes">> = {}
): BoardState {
  return {
    capacity: seed.capacity ?? DEFAULT_CAPACITY,
    checkIns: [],
    creditByEmail: {},
    creditEmails: {},
    creditStatuses: {},
    lastPrompt: WAITING_PROMPT,
    unusedCodes: seed.unusedCodes ?? [],
  };
}

export function applyCheckIn(
  state: BoardState,
  guest: ParsedGuest
): { state: BoardState; effect: CheckInEffect } {
  if (guest.checkedInAt === null) {
    return { effect: { kind: "ignored", reason: "not-checked-in" }, state };
  }

  const already = state.checkIns.find(
    (entry) =>
      entry.guestId === guest.guestId ||
      (guest.email.trim() !== "" &&
        normalizeEmail(entry.email) === normalizeEmail(guest.email))
  );
  if (already) {
    return { effect: { guestId: already.guestId, kind: "duplicate" }, state };
  }

  const checkIn = {
    checkedInAt: guest.checkedInAt,
    email: guest.email,
    firstName: guest.firstName,
    guestId: guest.guestId,
  };

  return {
    effect: { checkIn, kind: "checkedIn" },
    state: {
      ...state,
      checkIns: [...state.checkIns, checkIn],
      lastPrompt: `${guest.firstName} just checked in`,
    },
  };
}
