// The event singleton. One row, so reads are `.first()` on the table rather
// than an index lookup — there is nothing to narrow.
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { DEFAULT_CAPACITY, WAITING_PROMPT } from "./guests";

/** Cadence of a fast chain's self-reschedule while the door is live. */
export const FAST_POLL_MS = 30_000;

/**
 * How long a chain may go without claiming a hop before it is presumed dead
 * and someone else may adopt the token.
 *
 * The floor is one full hop: FAST_POLL_MS (30s) plus luma.ts's POLL_BUDGET_MS
 * (25s) is 55s worst case, so a healthy chain re-stamps at least every ~55s.
 * 120s gives that better than 2x of headroom while still being well under the
 * five-minute cron, so the cron is always the thing that revives a dead chain.
 */
export const FAST_POLL_STALE_MS = 120_000;

/**
 * Whether a fast chain is currently beating. Deliberately takes `now` as an
 * argument: this is only ever called from mutations, and nothing here may
 * tempt a query into reading the wall clock.
 */
export function fastChainIsAlive(event: Doc<"event">, now: number): boolean {
  return (
    event.fastPollToken !== undefined &&
    now - (event.fastPollAt ?? 0) < FAST_POLL_STALE_MS
  );
}

export async function readEvent(
  ctx: QueryCtx | MutationCtx
): Promise<Doc<"event"> | null> {
  return await ctx.db.query("event").first();
}

/**
 * The singleton, creating it on first write if the operator never ran
 * admin:configure. Mutation-only: a query must tolerate its absence, because a
 * query cannot create it.
 */
export async function requireEvent(ctx: MutationCtx): Promise<Doc<"event">> {
  const existing = await readEvent(ctx);
  if (existing) {
    return existing;
  }
  const id = await ctx.db.insert("event", {
    capacity: DEFAULT_CAPACITY,
    checkedInCount: 0,
    creditsAssigned: 0,
    creditsUnused: 0,
    // Empty until admin:configure runs. luma:poll refuses to run without it.
    eventId: "",
    lastPrompt: WAITING_PROMPT,
  });
  const created = await ctx.db.get("event", id);
  if (!created) {
    throw new Error("Event singleton disappeared immediately after insert.");
  }
  return created;
}

// --- The shared redeem link, read and written in one place -------------------
//
// Four optional fields on the singleton describe one thing: whether the next
// guest gets the shared URL instead of a code from the pool. Every caller — the
// grant path, admin:setSharedLink, admin:status — goes through
// sharedLinkState() rather than re-deciding what an absent field means, so "on"
// cannot mean one thing at the door and another on the dashboard.
//
// They live here, with the rest of the singleton's semantics, because a Convex
// module path cannot contain a hyphen and this repo's lint insists filenames be
// kebab-case: there is no legal filename for a `sharedLink` module.

/** Refuses a typo'd cap outright; the real provider cap is 150. */
const MAX_SHARED_CAP = 1_000_000;

export type SharedLinkState = {
  /** The whole question, answered: does the next new guest get the URL? */
  active: boolean;
  cap: number;
  enabled: boolean;
  remaining: number;
  url: string | null;
  used: number;
};

/**
 * Absent fields resolve to "off": cap 0 with no url, which is what production
 * looks like until admin:setSharedLink runs. `enabled` is the one field whose
 * absence means on — otherwise setting a url and a cap would silently do
 * nothing, and the flag exists only so an operator can switch the path off
 * without losing both values.
 */
export function sharedLinkState(event: Doc<"event">): SharedLinkState {
  const url = event.sharedRedeemUrl ?? "";
  const cap = event.sharedRedeemCap ?? 0;
  const used = event.sharedRedeemUsed ?? 0;
  const enabled = event.sharedRedeemEnabled !== false;
  const remaining = Math.max(0, cap - used);
  return {
    active: enabled && url !== "" && remaining > 0,
    cap,
    enabled,
    remaining,
    url: url === "" ? null : url,
    used,
  };
}

/**
 * The operator's `url` argument. Returns null for "" — the explicit clear —
 * and otherwise the trimmed string exactly as pasted, since a trailing slash
 * the provider issued is not ours to normalise away.
 *
 * Absolute http(s) only. This string is pasted into a guest's email, and a
 * runtime-configurable field that reaches an anchor tag has no business
 * accepting javascript: or data:.
 */
export function parseSharedUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch (error) {
    throw new Error(`url ${trimmed} is not an absolute URL.`, { cause: error });
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`url ${trimmed} must be http(s).`);
  }
  return trimmed;
}

/** The operator's `cap` argument: a whole number of redemptions. */
export function parseSharedCap(raw: number): number {
  if (!Number.isFinite(raw) || raw < 0 || raw > MAX_SHARED_CAP) {
    throw new Error(
      `cap ${raw} is out of range (0 <= cap <= ${MAX_SHARED_CAP}).`
    );
  }
  return Math.floor(raw);
}
