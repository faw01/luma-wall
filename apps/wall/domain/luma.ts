import { guestId, type ParsedGuest } from "./types";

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
