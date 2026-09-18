// THE SECURITY BOUNDARY.
//
// This is the only public function in the deployment. The wall browser holds an
// open websocket to Convex and can call anything registered with `query` /
// `mutation` / `action`, with any arguments it likes — there is no Next.js
// route in front of it any more. So the rule is absolute:
//
//   emails and credit codes must never appear in this file's return value.
//
// Two things enforce that, not one:
//   1. The `returns` validator below. Convex validates the returned value at
//      runtime and raises ReturnsValidationError on any field that is not
//      listed — so a future edit that spreads a checkIns row into `recent`
//      fails loudly on the first request instead of leaking quietly.
//   2. The explicit field pick in the map. No spreads anywhere in this file.
//
// The shape is boardSnapshotSchema from packages/checkin/snapshot.ts, exactly.
import { v } from "convex/values";
import { env, query } from "./_generated/server";
import { readEvent } from "./lib/event";
import { DEFAULT_CAPACITY, WAITING_PROMPT } from "./lib/guests";
import { secretsMatch } from "./lib/signature";

/**
 * The wall shows every arrival, and a Luma event this wall runs is capacity-
 * bounded in the low hundreds, so this never truncates in practice. It exists
 * so an unbounded table can never turn one subscriber into a 16K-read query.
 * If it ever did truncate, `checkedIn` stays exact — it comes from the
 * denormalized counter on the event row, not from recent.length.
 */
const RECENT_LIMIT = 500;

export const snapshot = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    // Checked before any read, so an unauthorised subscriber costs one
    // comparison and touches no data. Constant-time, and secretsMatch treats an
    // empty string on either side as a mismatch — so an unset WALL_VIEW_TOKEN
    // fails closed rather than opening the wall to everyone.
    if (!secretsMatch(args.token, env.WALL_VIEW_TOKEN)) {
      throw new Error("Wall view token rejected.");
    }

    const event = await readEvent(ctx);

    const newestFirst = await ctx.db
      .query("checkIns")
      .withIndex("by_checkedInAt")
      .order("desc")
      .take(RECENT_LIMIT);

    // boardSnapshot listed arrivals oldest-first; the index gives newest-first
    // so the take() is bounded at the useful end.
    const recent = newestFirst
      .slice()
      .reverse()
      .map((row) => ({ name: row.firstName, seed: row.guestId }));

    return {
      capacity: event?.capacity ?? DEFAULT_CAPACITY,
      checkedIn: event?.checkedInCount ?? 0,
      // boardSnapshot used checkIns.at(-1) — the newest arrival.
      lastGuest: newestFirst[0]?.firstName ?? null,
      lastPrompt: event?.lastPrompt ?? WAITING_PROMPT,
      lastSyncAt: event?.lastSyncAt ?? null,
      recent,
    };
  },
  returns: v.object({
    capacity: v.number(),
    checkedIn: v.number(),
    lastGuest: v.union(v.string(), v.null()),
    lastPrompt: v.string(),
    lastSyncAt: v.union(v.number(), v.null()),
    recent: v.array(v.object({ name: v.string(), seed: v.string() })),
  }),
});
