import { z } from "zod";

export type GuestId = string & { readonly __brand: "GuestId" };

export function guestId(value: string): GuestId {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new Error("guest id is empty");
  }
  return trimmed as GuestId;
}

export const checkInSchema = z.object({
  checkedInAt: z.number(),
  email: z.string(),
  firstName: z.string(),
  guestId: z.string().min(1).transform(guestId),
});
export type CheckIn = z.output<typeof checkInSchema>;

export const creditEmailRecordSchema = z.object({
  /** Unix ms when the send was attempted. */
  at: z.number(),
  /** Provider or network error when it failed. */
  error: z.string().optional(),
  /** Provider message id when the send succeeded. */
  id: z.string().optional(),
  status: z.enum(["sent", "failed", "skipped", "sending"]),
});
export type CreditEmailRecord = z.output<typeof creditEmailRecordSchema>;
export type CreditEmailStatus = CreditEmailRecord["status"];

export const creditObservationSchema = z.object({
  at: z.number(),
  detail: z.string(),
  status: z.enum(["available", "redeemed", "unavailable"]),
});
export const creditCheckSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("confirmed"),
    observation: creditObservationSchema,
  }),
  z.object({ at: z.number(), kind: z.literal("unknown"), reason: z.string() }),
]);
export const creditStatusSchema = z.object({
  firstObservedRedeemedAt: z.number().nullable(),
  lastConfirmed: creditObservationSchema.nullable(),
  latest: creditCheckSchema,
});
export type CreditCheck = z.output<typeof creditCheckSchema>;
export type CreditStatus = z.output<typeof creditStatusSchema>;

/** The whole event in one value: who arrived, which code each email holds, what was sent, what the provider said. */
export const boardSchema = z.object({
  capacity: z.number().int().positive(),
  checkIns: z.array(checkInSchema),
  creditByEmail: z.record(z.string(), z.string().min(1)),
  /** Keyed by normalised email. Only guests who received a code appear here. */
  creditEmails: z.record(z.string(), creditEmailRecordSchema),
  creditStatuses: z.record(z.string(), creditStatusSchema).default({}),
  lastPrompt: z.string(),
  unusedCodes: z.array(z.string().min(1)),
});
export type Board = z.output<typeof boardSchema>;

export type CheckInEffect =
  | { kind: "checkedIn"; checkIn: CheckIn }
  | { kind: "duplicate"; guestId: GuestId }
  | { kind: "ignored"; reason: "not-checked-in" | "unknown-type" };

export type CreditResult =
  | { kind: "code"; code: string }
  | { kind: "alreadySent" }
  | { kind: "noneAvailable" };

export type ParsedGuest = {
  guestId: GuestId;
  email: string;
  firstName: string;
  checkedInAt: number | null;
};

export const WAITING_PROMPT = "waiting for the first guest";
export const DEFAULT_CAPACITY = 100;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emptyBoard(
  seed: Partial<Pick<Board, "capacity" | "unusedCodes">> = {}
): Board {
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
  state: Board,
  guest: ParsedGuest
): { state: Board; effect: CheckInEffect } {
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

export function assignUnusedCode(
  state: Board,
  email: string
): { state: Board; result: CreditResult } {
  const key = normalizeEmail(email);
  if (key in state.creditByEmail) {
    return { result: { kind: "alreadySent" }, state };
  }

  const [next, ...rest] = state.unusedCodes;
  if (next === undefined) {
    return { result: { kind: "noneAvailable" }, state };
  }

  return {
    result: { code: next, kind: "code" },
    state: {
      ...state,
      creditByEmail: { ...state.creditByEmail, [key]: next },
      unusedCodes: rest,
    },
  };
}
