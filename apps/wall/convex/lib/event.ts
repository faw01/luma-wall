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
