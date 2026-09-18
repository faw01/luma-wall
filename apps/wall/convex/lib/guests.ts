// A line-for-line port of the pure half of packages/checkin (board.ts's
// normalizeEmail/WAITING_PROMPT and luma.ts's parseLumaWebhook). No Convex
// context, no Node builtins, no zod — so both the V8 http action and the
// "use node" poll action can import it.
//
// Why a port rather than `import { parseLumaWebhook } from "@repo/checkin/luma"`:
// that module is importable in principle (pure + zod), but @repo/luma/reader,
// which the poll action needs, starts with `import "server-only"` — that package
// throws at import time outside a React Server Component graph, which would kill
// the action at module load. Rather than import one sibling and inline the other,
// both are inlined. See the report for the one-line repo change that would let
// these be imported instead.
import { v } from "convex/values";

export const WAITING_PROMPT = "waiting for the first guest";
export const DEFAULT_CAPACITY = 100;

/** Luma's webhook `data` object and its roster rows carry the same field names. */
export type ParsedGuest = {
  guestId: string;
  email: string;
  firstName: string;
  checkedInAt: number | null;
};

/** The wire shape for ParsedGuest, shared by ingestGuest and applyRoster. */
export const parsedGuestValidator = v.object({
  checkedInAt: v.union(v.number(), v.null()),
  email: v.string(),
  firstName: v.string(),
  guestId: v.string(),
});

const NAME_WHITESPACE_PATTERN = /\s+/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function promptFor(firstName: string): string {
  return `${firstName} just checked in`;
}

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

export type ParseResult =
  | { kind: "guest"; guest: ParsedGuest }
  | { kind: "ignored"; reason: "unknown-type" };

/** A Luma `guest.updated` payload, as delivered by the webhook. */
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
  // packages/checkin threw here via guestId() on a blank id. An uncaught throw
  // inside an http action is an opaque 500 and Luma would retry it forever, so
  // a blank id is ignored instead.
  const id = data.id.trim();
  if (id.length === 0) {
    return { kind: "ignored", reason: "unknown-type" };
  }

  const email = typeof data.user_email === "string" ? data.user_email : "";

  return {
    guest: {
      checkedInAt: earliestCheckIn(data.event_tickets),
      email,
      firstName: firstNameOf(data),
      guestId: id,
    },
    kind: "guest",
  };
}

/**
 * A row from Luma's `list_guests`. reconcileGuests wrapped each roster row in a
 * synthetic `guest.updated` envelope and reused the webhook parser; so does this.
 */
export function parseGuestRow(row: unknown): ParseResult {
  return parseLumaWebhook({ data: row, type: "guest.updated" });
}

/**
 * The checked-in guests from a roster, earliest arrival first, with the same
 * de-duplication applyCheckIn did: a guest is dropped if an earlier-arriving
 * guest already claimed their guestId or their (non-blank) normalised email.
 *
 * reconcileGuests got this for free by replaying ingestWebhook over an empty
 * board in checkedInAt order. Doing it up front here means applyRoster can diff
 * the result against the table row by row instead of truncating and rebuilding.
 */
export function activeGuests(rows: readonly ParsedGuest[]): ParsedGuest[] {
  const sorted = rows
    .filter(
      (guest): guest is ParsedGuest & { checkedInAt: number } =>
        guest.checkedInAt !== null
    )
    .slice()
    .sort((a, b) => a.checkedInAt - b.checkedInAt);

  const byGuestId = new Set<string>();
  const byEmail = new Set<string>();
  const kept: ParsedGuest[] = [];
  for (const guest of sorted) {
    const key = normalizeEmail(guest.email);
    if (byGuestId.has(guest.guestId) || (key !== "" && byEmail.has(key))) {
      continue;
    }
    byGuestId.add(guest.guestId);
    if (key !== "") {
      byEmail.add(key);
    }
    kept.push(guest);
  }
  return kept;
}
