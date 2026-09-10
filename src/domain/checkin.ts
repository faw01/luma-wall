import {
  DEFAULT_CAPACITY,
  WAITING_PROMPT,
  type BoardState,
  type CheckInEffect,
  type ParsedGuest,
} from "./types";

export function emptyBoard(
  seed: Partial<Pick<BoardState, "capacity" | "unusedCodes">> = {},
): BoardState {
  return {
    capacity: seed.capacity ?? DEFAULT_CAPACITY,
    checkIns: [],
    lastPrompt: WAITING_PROMPT,
    creditByEmail: {},
    unusedCodes: seed.unusedCodes ?? [],
  };
}

export function applyCheckIn(
  state: BoardState,
  guest: ParsedGuest,
): { state: BoardState; effect: CheckInEffect } {
  if (guest.checkedInAt === null) {
    return { state, effect: { kind: "ignored", reason: "not-checked-in" } };
  }

  const already = state.checkIns.find(
    (entry) => entry.guestId === guest.guestId,
  );
  if (already) {
    return { state, effect: { kind: "duplicate", guestId: guest.guestId } };
  }

  const checkIn = {
    guestId: guest.guestId,
    firstName: guest.firstName,
    email: guest.email,
    checkedInAt: guest.checkedInAt,
  };

  return {
    state: {
      ...state,
      checkIns: [...state.checkIns, checkIn],
      lastPrompt: `${guest.firstName} just checked in`,
    },
    effect: { kind: "checkedIn", checkIn },
  };
}

export function formatCount(n: number): string {
  return n.toString().padStart(3, "0");
}
