import {
  applyCheckIn,
  assignUnusedCode,
  type Board,
  type CheckInEffect,
  type CreditResult,
  guestId,
  type ParsedGuest,
  WAITING_PROMPT,
} from "./board";

const NAME_WHITESPACE_PATTERN = /\s+/;

export type ParseResult =
  | { kind: "guest"; guest: ParsedGuest }
  | { kind: "ignored"; reason: "unknown-type" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function firstNameOf(data: Record<string, unknown>): string {
  const first = data.user_first_name;
  if (typeof first === "string" && first.trim().length > 0) {
    return first.trim();
  }
  const full = data.user_name;
  if (typeof full === "string" && full.trim().length > 0) {
    const [token] = full.trim().split(NAME_WHITESPACE_PATTERN);
    if (token) {
      return token;
    }
  }
  return "guest";
}

function earliestCheckIn(tickets: unknown): number | null {
  if (!Array.isArray(tickets)) {
    return null;
  }
  let earliest: number | null = null;
  for (const ticket of tickets) {
    if (!isRecord(ticket)) {
      continue;
    }
    const raw = ticket.checked_in_at;
    if (typeof raw !== "string") {
      continue;
    }
    const ms = Date.parse(raw);
    if (!Number.isFinite(ms)) {
      continue;
    }
    if (earliest === null || ms < earliest) {
      earliest = ms;
    }
  }
  return earliest;
}

/** A Luma `guest.updated` payload, as delivered by the webhook or rebuilt from a roster row. */
export function parseLumaWebhook(payload: unknown): ParseResult {
  if (!isRecord(payload)) {
    return { kind: "ignored", reason: "unknown-type" };
  }
  if (payload.type !== "guest.updated") {
    return { kind: "ignored", reason: "unknown-type" };
  }
  const { data } = payload;
  if (!isRecord(data) || typeof data.id !== "string") {
    return { kind: "ignored", reason: "unknown-type" };
  }

  const email = typeof data.user_email === "string" ? data.user_email : "";

  return {
    guest: {
      checkedInAt: earliestCheckIn(data.event_tickets),
      email,
      firstName: firstNameOf(data),
      guestId: guestId(data.id),
    },
    kind: "guest",
  };
}

export type IngestResult = {
  state: Board;
  effect: CheckInEffect;
  credit: CreditResult | null;
};

/** One delivery: parse, check the guest in, and assign a code if they have an email. */
export function ingestWebhook(state: Board, payload: unknown): IngestResult {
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

/** Rebuild the arrivals from a full roster, keeping every credit already assigned. */
export function reconcileGuests(previous: Board, guests: unknown[]): Board {
  const active = guests
    .flatMap((guest) => {
      const payload = { data: guest, type: "guest.updated" };
      const parsed = parseLumaWebhook(payload);
      return parsed.kind === "guest" && parsed.guest.checkedInAt !== null
        ? [{ at: parsed.guest.checkedInAt, payload }]
        : [];
    })
    .sort((a, b) => a.at - b.at);
  let state: Board = {
    ...previous,
    checkIns: [],
    lastPrompt: WAITING_PROMPT,
  };
  for (const { payload } of active) {
    ({ state } = ingestWebhook(state, payload));
  }
  return state;
}
