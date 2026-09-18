// The arrivals. Ports applyCheckIn / ingestWebhook / reconcileGuests from
// packages/checkin onto rows.
//
// Both entry points are internal. The browser never writes; it only subscribes
// to board.snapshot.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { grantFor } from "./grants";
import { fastChainIsAlive, requireEvent } from "./lib/event";
import {
  activeGuests,
  normalizeEmail,
  parsedGuestValidator,
  promptFor,
  WAITING_PROMPT,
} from "./lib/guests";

/**
 * Upper bound on one reconcile. A Luma event this wall would ever run is in the
 * hundreds; 2000 keeps the mutation inside the ~16K read / ~8K write ceilings
 * with room to spare. Crossing it throws rather than silently truncating, which
 * would look like a mass removal on the wall.
 */
const MAX_ROSTER = 2000;

/**
 * How stale the last reconcile must be before a webhook delivery is allowed to
 * trigger a fresh Luma poll. The old Next.js webhook ran a full sync on EVERY
 * delivery; this keeps that self-healing behaviour while capping it at one poll
 * a minute no matter how many guests arrive at once.
 */
const WEBHOOK_RECONCILE_MS = 60_000;

/**
 * What the guest was handed. "shared" is the primary path (the capped shared
 * redeem link); "code" is the fallback once that cap is spent. "alreadySent"
 * covers both kinds — grants.grantFor refuses a second grant of either.
 */
const grantOutcome = v.union(
  v.literal("shared"),
  v.literal("code"),
  v.literal("alreadySent"),
  v.literal("noneAvailable"),
  v.null()
);

/**
 * reconcileGuests, per row.
 *
 * The original threw the arrivals array away and replayed every checked-in
 * guest onto an empty board in arrival order. Three things fell out of that,
 * and all three are preserved here:
 *
 *   1. Guests who are checked in appear.
 *   2. Guests whose check-in was undone in Luma disappear — they simply were
 *      not replayed. Here that is an explicit delete of every row whose guestId
 *      is absent from the roster (the loop near the bottom).
 *   3. Grants already made survive, because they lived on the board root,
 *      which reconcileGuests spread through untouched. Here they survive
 *      because this mutation never writes the credits or sharedGrants tables
 *      except to hand out a new grant: a removed guest keeps their code or
 *      their shared link, and neither is returned to the pool or to the cap.
 *      That matches the old behaviour exactly — unusedCodes never grew back —
 *      and it is what makes a re-check-in return the same grant.
 *
 * De-duplication (same guestId, or same non-blank normalised email) happens in
 * activeGuests, in arrival order, so the earliest check-in wins as it did when
 * applyCheckIn reported the later one as a duplicate.
 */
export const applyRoster = internalMutation({
  args: { guests: v.array(parsedGuestValidator) },
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one reconcile pass — upsert, assign, remove, recount. Splitting it would hide that all four happen in a single transaction, which is the property the whole design rests on.
  handler: async (ctx, args) => {
    if (args.guests.length > MAX_ROSTER) {
      throw new Error(
        `Roster of ${args.guests.length} exceeds the ${MAX_ROSTER}-guest reconcile window.`
      );
    }

    const active = activeGuests(args.guests);

    // Bounded read of the whole table, deliberately one over the cap so an
    // oversized table is detected instead of quietly half-reconciled.
    const existing = await ctx.db
      .query("checkIns")
      .withIndex("by_checkedInAt")
      .take(MAX_ROSTER + 1);
    if (existing.length > MAX_ROSTER) {
      throw new Error(
        `checkIns holds more than ${MAX_ROSTER} rows; reconcile would truncate.`
      );
    }

    const byGuestId = new Map(existing.map((row) => [row.guestId, row]));
    const seen = new Set<string>();
    let added = 0;
    let updated = 0;
    let removed = 0;
    let codesAssigned = 0;
    let codesExhausted = 0;
    let sharedGranted = 0;
    let latestName: string | null = null;

    for (const guest of active) {
      // activeGuests has already dropped every null, but the validator's type
      // is still number | null.
      if (guest.checkedInAt === null) {
        continue;
      }
      const { checkedInAt } = guest;
      const emailKey = normalizeEmail(guest.email);
      seen.add(guest.guestId);

      const row = byGuestId.get(guest.guestId);
      if (row) {
        if (
          row.checkedInAt !== checkedInAt ||
          row.email !== guest.email ||
          row.emailKey !== emailKey ||
          row.firstName !== guest.firstName
        ) {
          // biome-ignore lint/performance/noAwaitInLoops: one reconcile pass inside one transaction; rows are written in arrival order so the newest arrival is well defined.
          await ctx.db.patch("checkIns", row._id, {
            checkedInAt,
            email: guest.email,
            emailKey,
            firstName: guest.firstName,
          });
          updated += 1;
        }
      } else {
        await ctx.db.insert("checkIns", {
          checkedInAt,
          email: guest.email,
          emailKey,
          firstName: guest.firstName,
          guestId: guest.guestId,
        });
        added += 1;
      }

      // The old reconcile ran assignUnusedCode for every active guest on every
      // sync; it short-circuited on `alreadySent`. Same here, except the grant
      // is now a shared link until the cap is spent — and grantFor advances
      // that cap inside this transaction, so guest N of this very loop sees
      // guest N-1's grant.
      if (emailKey !== "") {
        const grant = await grantFor(ctx, guest.email);
        if (grant.kind === "code") {
          codesAssigned += 1;
        } else if (grant.kind === "shared") {
          sharedGranted += 1;
        } else if (grant.kind === "noneAvailable") {
          codesExhausted += 1;
        }
      }

      // `active` is sorted by arrival, so the last one through is the newest.
      latestName = guest.firstName;
    }

    for (const row of existing) {
      if (!seen.has(row.guestId)) {
        // biome-ignore lint/performance/noAwaitInLoops: removals run in the same transaction as the upserts above; parallelising them would let the counter drift.
        await ctx.db.delete("checkIns", row._id);
        removed += 1;
      }
    }

    const event = await requireEvent(ctx);
    await ctx.db.patch("event", event._id, {
      // Absolute, not a delta: every sync re-establishes the true count, so
      // the denormalized counter cannot drift from the table.
      checkedInCount: active.length,
      creditsAssigned: event.creditsAssigned + codesAssigned,
      creditsUnused: Math.max(0, event.creditsUnused - codesAssigned),
      lastPollError: undefined,
      lastPollErrorAt: undefined,
      lastPrompt: latestName === null ? WAITING_PROMPT : promptFor(latestName),
      lastSyncAt: Date.now(),
    });

    // Nothing else drains the mail outbox, so a grant has to schedule its own
    // delivery. Guarded on an actual grant: an unchanged roster (the common
    // case, every poll) must not queue an action that would find nothing.
    if (codesAssigned + sharedGranted > 0) {
      await ctx.scheduler.runAfter(0, internal.mail.deliverCredits, {});
    }

    return {
      added,
      checkedIn: active.length,
      codesAssigned,
      codesExhausted,
      removed,
      sharedGranted,
      updated,
    };
  },
  returns: v.object({
    added: v.number(),
    checkedIn: v.number(),
    // Codes popped from the pool this pass, i.e. guests past the shared cap.
    codesAssigned: v.number(),
    // Guests who were owed something and got nothing: the shared cap is spent
    // AND the code pool is empty.
    codesExhausted: v.number(),
    removed: v.number(),
    // Shared redeem links handed out this pass.
    sharedGranted: v.number(),
    updated: v.number(),
  }),
});

/**
 * ingestWebhook, per row: one `guest.updated` delivery.
 *
 * Idempotent by guestId — a redelivery of the same payload finds the row and
 * reports "duplicate" without touching anything, and without consuming a second
 * grant (grants.grantFor is keyed by email and is itself idempotent, so even a
 * guest whose check-in was undone and redone is handed back what they already
 * hold rather than a shared link on top of a code).
 */
export const ingestGuest = internalMutation({
  args: { guest: parsedGuestValidator },
  handler: async (ctx, args) => {
    const { guest } = args;
    const emailKey = normalizeEmail(guest.email);

    const byGuestId = await ctx.db
      .query("checkIns")
      .withIndex("by_guestId", (q) => q.eq("guestId", guest.guestId))
      .first();

    if (guest.checkedInAt === null) {
      // DIVERGENCE, deliberate: applyCheckIn returned
      // { ignored: "not-checked-in" } and left the board alone, so an undone
      // check-in stayed on the wall until the next full reconcile removed it.
      // Removing it here converges to the same state, just sooner. Change this
      // branch back to a plain `ignored` for strict parity.
      if (!byGuestId) {
        return { effect: "ignored" as const, grant: null };
      }
      await ctx.db.delete("checkIns", byGuestId._id);
      const event = await requireEvent(ctx);
      const next = Math.max(0, event.checkedInCount - 1);
      await ctx.db.patch("event", event._id, {
        checkedInCount: next,
        // The wall should stop naming someone who is no longer on it.
        lastPrompt: next === 0 ? WAITING_PROMPT : event.lastPrompt,
      });
      return { effect: "removed" as const, grant: null };
    }

    const byEmail =
      emailKey === ""
        ? null
        : await ctx.db
            .query("checkIns")
            .withIndex("by_emailKey", (q) => q.eq("emailKey", emailKey))
            .first();

    if (byGuestId || byEmail) {
      // applyCheckIn kept the first check-in and reported the later one as a
      // duplicate, changing neither the arrivals nor lastPrompt.
      return { effect: "duplicate" as const, grant: null };
    }

    await ctx.db.insert("checkIns", {
      checkedInAt: guest.checkedInAt,
      email: guest.email,
      emailKey,
      firstName: guest.firstName,
      guestId: guest.guestId,
    });

    const grant = emailKey === "" ? null : await grantFor(ctx, guest.email);
    const tookCode = grant?.kind === "code" ? 1 : 0;

    // Read AFTER the grant: grantFor patches sharedRedeemUsed itself, and this
    // patch must not be built from a snapshot taken before that write.
    const event = await requireEvent(ctx);
    await ctx.db.patch("event", event._id, {
      checkedInCount: event.checkedInCount + 1,
      creditsAssigned: event.creditsAssigned + tookCode,
      creditsUnused: Math.max(0, event.creditsUnused - tookCode),
      lastPrompt: promptFor(guest.firstName),
    });

    if (grant) {
      await ctx.scheduler.runAfter(0, internal.mail.deliverCredits, {});
    }

    return { effect: "checkedIn" as const, grant: grant?.kind ?? null };
  },
  returns: v.object({
    effect: v.union(
      v.literal("checkedIn"),
      v.literal("duplicate"),
      v.literal("removed"),
      v.literal("ignored")
    ),
    grant: grantOutcome,
  }),
});

/**
 * Debounced permission to run a full Luma poll off the back of a webhook.
 * Atomic: the stamp is written in the same transaction as the check, so a burst
 * of simultaneous deliveries yields exactly one `true`.
 */
export const claimReconcile = internalMutation({
  args: {},
  handler: async (ctx) => {
    const event = await requireEvent(ctx);
    const now = Date.now();
    if (now - (event.reconcileClaimedAt ?? 0) < WEBHOOK_RECONCILE_MS) {
      return false;
    }
    await ctx.db.patch("event", event._id, { reconcileClaimedAt: now });
    return true;
  },
  returns: v.boolean(),
});

/**
 * The fast-poll claim. THE thing that keeps exactly one fast chain alive.
 *
 * luma:poll calls this before it does any work and does not get a vote: the
 * decision is a serializable transaction on the event row, so a burst of
 * would-be starters (the five-minute cron landing on top of a webhook-
 * scheduled poll landing on top of goLive) resolves to exactly one winner.
 * The action's only job is to obey the token it gets back.
 *
 * `token` absent means "I am not part of a chain" — the cron and the webhook
 * sweep. Such a poll may START a chain, but only when no live one exists.
 * `token` present means "I am hop N of a chain"; it continues only while it
 * still holds the claim.
 *
 * Returns the token to reschedule with, or null for "do not reschedule".
 */
export const claimFastPoll = internalMutation({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const event = await requireEvent(ctx);
    const now = Date.now();

    // Fast mode off, or the window closed. standDown lands here too — it
    // clears liveUntil, so the very next hop of a running chain is refused
    // instead of coasting to the original deadline. The state is wiped on the
    // way out so the next goLive starts clean, guarded so the ordinary cron
    // poll does not write to the event row on every tick.
    if (event.liveUntil === undefined || now >= event.liveUntil) {
      if (event.liveUntil !== undefined || event.fastPollToken !== undefined) {
        await ctx.db.patch("event", event._id, {
          fastPollAt: undefined,
          fastPollToken: undefined,
          liveUntil: undefined,
        });
      }
      return { fast: false, token: null };
    }

    if (args.token !== undefined) {
      // A hop of an existing chain. It lost the claim if standDown cleared the
      // token or another chain took over; either way it exits rather than
      // forking. Otherwise the heartbeat advances and it carries on.
      if (args.token !== event.fastPollToken) {
        return { fast: true, token: null };
      }
      await ctx.db.patch("event", event._id, { fastPollAt: now });
      return { fast: true, token: args.token };
    }

    // Chainless caller. It may only start a chain when there is no live one —
    // this single branch is what stops the five-minute cron from spawning a
    // second chain, then a third, every time it fires during live mode. The
    // liveness test is shared with admin:goLive so the two can never disagree
    // about whether a chain already exists.
    if (fastChainIsAlive(event, now)) {
      return { fast: true, token: null };
    }

    // No chain, or the last one stopped beating because its action was killed
    // before it could reschedule. Adopt. This is the recovery path: live mode
    // can never be silently dead for longer than one cron interval past the
    // stale window.
    const token = crypto.randomUUID();
    await ctx.db.patch("event", event._id, {
      fastPollAt: now,
      fastPollToken: token,
    });
    return { fast: true, token };
  },
  returns: v.object({
    fast: v.boolean(),
    token: v.union(v.string(), v.null()),
  }),
});

/**
 * Records a failed poll for the operator. Kept separate from applyRoster so a
 * failure never touches the arrivals — a Luma outage must leave the wall
 * showing the last good roster, not an empty one.
 */
export const recordPollFailure = internalMutation({
  args: { error: v.string() },
  handler: async (ctx, args) => {
    const event = await requireEvent(ctx);
    await ctx.db.patch("event", event._id, {
      lastPollError: args.error.slice(0, 500),
      lastPollErrorAt: Date.now(),
    });
    return null;
  },
  returns: v.null(),
});
