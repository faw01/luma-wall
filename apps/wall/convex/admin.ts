// Operator surface. All internal — run these with `npx convex run`, never from
// the browser. These are also the migration entry points off the Blob ledger.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery } from "./_generated/server";
import { fastChainIsAlive, readEvent, requireEvent } from "./lib/event";
import { DEFAULT_CAPACITY, WAITING_PROMPT } from "./lib/guests";

/**
 * One-time setup. Without an eventId, luma:poll refuses to run.
 *
 *   npx convex run admin:configure '{"eventId":"evt-...","capacity":100}'
 */
export const configure = internalMutation({
  args: {
    capacity: v.optional(v.number()),
    eventId: v.string(),
  },
  handler: async (ctx, args) => {
    const eventId = args.eventId.trim();
    if (eventId === "") {
      throw new Error("eventId is required.");
    }
    const capacity = args.capacity ?? DEFAULT_CAPACITY;
    if (!Number.isFinite(capacity) || capacity <= 0 || capacity > 100_000) {
      throw new Error(`capacity ${capacity} is out of range.`);
    }
    const event = await requireEvent(ctx);
    await ctx.db.patch("event", event._id, {
      capacity: Math.floor(capacity),
      eventId,
    });
    return null;
  },
  returns: v.null(),
});

/**
 * Stores the Luma MCP OAuth client + tokens produced by `bun luma:connect`.
 * Both arguments are the JSON.stringify of the shapes in
 * packages/luma/connection.ts (OAuthClientInformation and OAuthTokens).
 */
export const saveConnection = internalMutation({
  args: { clientJson: v.string(), tokensJson: v.string() },
  handler: async (ctx, args) => {
    // Parsed only to reject malformed JSON at the door; the MCP SDK owns the
    // real shape, so it is stored as the string it arrived as.
    JSON.parse(args.clientJson);
    JSON.parse(args.tokensJson);

    const existing = await ctx.db.query("lumaConnection").first();
    if (existing) {
      await ctx.db.patch("lumaConnection", existing._id, {
        clientJson: args.clientJson,
        tokensJson: args.tokensJson,
        updatedAt: Date.now(),
      });
      return null;
    }
    await ctx.db.insert("lumaConnection", {
      clientJson: args.clientJson,
      tokensJson: args.tokensJson,
      updatedAt: Date.now(),
    });
    return null;
  },
  returns: v.null(),
});

/**
 * Persists refreshed OAuth tokens. The MCP SDK rotates them during ordinary
 * reads, so the poll action writes them back through here — losing a rotation
 * means the next poll starts from a dead refresh token.
 */
export const saveTokens = internalMutation({
  args: { tokensJson: v.string() },
  handler: async (ctx, args) => {
    JSON.parse(args.tokensJson);
    const existing = await ctx.db.query("lumaConnection").first();
    if (!existing) {
      throw new Error(
        "No Luma connection to update. Run admin:saveConnection."
      );
    }
    await ctx.db.patch("lumaConnection", existing._id, {
      tokensJson: args.tokensJson,
      updatedAt: Date.now(),
    });
    return null;
  },
  returns: v.null(),
});

/** What luma:poll needs to open a reader. Internal only — these are secrets. */
export const connection = internalQuery({
  args: {},
  handler: async (ctx) => {
    const event = await readEvent(ctx);
    const conn = await ctx.db.query("lumaConnection").first();
    if (!(event && conn) || event.eventId === "") {
      return null;
    }
    return {
      clientJson: conn.clientJson,
      eventId: event.eventId,
      tokensJson: conn.tokensJson,
    };
  },
  returns: v.union(
    v.null(),
    v.object({
      clientJson: v.string(),
      eventId: v.string(),
      tokensJson: v.string(),
    })
  ),
});

/**
 * Upper bound on one goLive. Live mode is a door shift, not a deployment
 * setting; anything past a day is a typo, and a typo here is the one that
 * quietly bills 30s polling for a month.
 */
const MAX_LIVE_HOURS = 24;
const MS_PER_HOUR = 3_600_000;

/**
 * Switch the door to 30-second polling for `hours`, then fall back to the
 * five-minute cron on its own.
 *
 *   npx convex run admin:goLive '{"hours":4}'
 *
 * Deliberately a mutation and not an env var. Convex crons are fixed at deploy
 * time, so an env-driven interval would still need a redeploy to move — which
 * is no use when the doors have already opened. This writes a deadline to the
 * event row instead, and luma:poll reschedules itself against it.
 *
 * Idempotent in the way that matters: calling it again while a chain is
 * already beating extends the deadline and leaves that chain alone. Minting a
 * fresh token here would orphan the live chain and leave the door slow until
 * the next cron tick adopted it.
 */
export const goLive = internalMutation({
  args: { hours: v.number() },
  handler: async (ctx, args) => {
    const { hours } = args;
    if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_LIVE_HOURS) {
      throw new Error(
        `hours ${hours} is out of range (0 < hours <= ${MAX_LIVE_HOURS}).`
      );
    }
    const event = await requireEvent(ctx);
    const now = Date.now();
    const liveUntil = now + Math.round(hours * MS_PER_HOUR);

    if (fastChainIsAlive(event, now)) {
      await ctx.db.patch("event", event._id, { liveUntil });
      return { liveUntil, started: false };
    }

    // Claiming the token in the SAME transaction as the schedule is what keeps
    // two simultaneous goLive calls from producing two chains: the loser sees
    // the winner's fresh heartbeat and takes the branch above.
    const token = crypto.randomUUID();
    await ctx.db.patch("event", event._id, {
      fastPollAt: now,
      fastPollToken: token,
      liveUntil,
    });
    // Kick the first hop now instead of waiting up to five minutes for the
    // cron to notice that live mode turned on.
    await ctx.scheduler.runAfter(0, internal.luma.poll, { fastToken: token });
    return { liveUntil, started: true };
  },
  returns: v.object({ liveUntil: v.number(), started: v.boolean() }),
});

/**
 * Back to the five-minute cron, now.
 *
 *   npx convex run admin:standDown
 *
 * Clearing liveUntil is what stops the chain, and clearing the token is the
 * belt to that braces: the in-flight hop that is already sitting in the
 * scheduler will run its poll once more (harmless — it is the same work the
 * cron does) and then be refused a reschedule on both counts. There is no
 * scheduled job to cancel, because a chain only ever has one hop queued.
 */
export const standDown = internalMutation({
  args: {},
  handler: async (ctx) => {
    const event = await requireEvent(ctx);
    const stopped =
      event.liveUntil !== undefined || event.fastPollToken !== undefined;
    await ctx.db.patch("event", event._id, {
      fastPollAt: undefined,
      fastPollToken: undefined,
      liveUntil: undefined,
    });
    return { stopped };
  },
  returns: v.object({ stopped: v.boolean() }),
});

/** Bounded so the wipe cannot exceed the ~8K writes-per-mutation limit. */
const MAX_WIPE = 4000;

/**
 * DESTRUCTIVE. Clears the arrivals and the credit pool so a rehearsal can be
 * wiped before doors open. Keeps the Luma connection — you do not want to redo
 * the OAuth dance at 6pm — and keeps eventId and capacity.
 *
 * Also leaves live mode running, deliberately: wiping a rehearsal board at the
 * door should not drop you back to five-minute polling. Use admin:standDown
 * for that.
 *
 *   npx convex run admin:reset '{"confirm":"yes-wipe-the-board"}'
 */
export const reset = internalMutation({
  args: { confirm: v.literal("yes-wipe-the-board") },
  handler: async (ctx) => {
    const checkIns = await ctx.db.query("checkIns").take(MAX_WIPE);
    for (const row of checkIns) {
      // biome-ignore lint/performance/noAwaitInLoops: a bounded wipe inside one transaction; the deletes must be sequential so a partial failure rolls the whole reset back.
      await ctx.db.delete("checkIns", row._id);
    }
    const credits = await ctx.db.query("credits").take(MAX_WIPE);
    for (const row of credits) {
      // biome-ignore lint/performance/noAwaitInLoops: a bounded wipe inside one transaction; the deletes must be sequential so a partial failure rolls the whole reset back.
      await ctx.db.delete("credits", row._id);
    }
    const event = await requireEvent(ctx);
    await ctx.db.patch("event", event._id, {
      checkedInCount: 0,
      creditsAssigned: 0,
      creditsUnused: 0,
      lastPollError: undefined,
      lastPollErrorAt: undefined,
      lastPrompt: WAITING_PROMPT,
      lastSyncAt: undefined,
      reconcileClaimedAt: undefined,
    });
    return { checkIns: checkIns.length, credits: credits.length };
  },
  returns: v.object({ checkIns: v.number(), credits: v.number() }),
});

/**
 * Operator dashboard. Counts come from the denormalized counters on the event
 * singleton — Convex has no count operator, and scanning the tables to build
 * one would grow with the event.
 */
export const status = internalQuery({
  args: {},
  handler: async (ctx) => {
    const event = await readEvent(ctx);
    if (!event) {
      return null;
    }
    return {
      capacity: event.capacity,
      checkedInCount: event.checkedInCount,
      creditsAssigned: event.creditsAssigned,
      creditsUnused: event.creditsUnused,
      eventId: event.eventId,
      fastPollAt: event.fastPollAt ?? null,
      fastPollToken: event.fastPollToken ?? null,
      lastPollError: event.lastPollError ?? null,
      lastPollErrorAt: event.lastPollErrorAt ?? null,
      lastPrompt: event.lastPrompt,
      lastSyncAt: event.lastSyncAt ?? null,
      liveUntil: event.liveUntil ?? null,
    };
  },
  returns: v.union(
    v.null(),
    v.object({
      capacity: v.number(),
      checkedInCount: v.number(),
      creditsAssigned: v.number(),
      creditsUnused: v.number(),
      eventId: v.string(),
      // The fast-poll dial. fastPollToken is the live chain's identity, not a
      // secret; it is here because "is there exactly one chain?" is the only
      // question worth asking of this feature, and this is the answer.
      fastPollAt: v.union(v.number(), v.null()),
      fastPollToken: v.union(v.string(), v.null()),
      lastPollError: v.union(v.string(), v.null()),
      lastPollErrorAt: v.union(v.number(), v.null()),
      lastPrompt: v.string(),
      lastSyncAt: v.union(v.number(), v.null()),
      liveUntil: v.union(v.number(), v.null()),
    })
  ),
});
