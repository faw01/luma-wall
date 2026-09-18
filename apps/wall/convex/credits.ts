// The credit pool. Replaces board.unusedCodes[] / creditByEmail{} /
// creditEmails{} / creditStatuses{}.
//
// Everything here is internal. A credit code must never be reachable from the
// browser — see board.ts for the one query the wall is allowed to call.
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { requireEvent } from "./lib/event";
import { normalizeEmail } from "./lib/guests";

/** Bounded so one import call can never blow the ~8K writes-per-mutation limit. */
const MAX_CODES_PER_CALL = 1000;

/** Mirrors CreditResult from packages/checkin/board.ts. */
export type CreditResult =
  | { kind: "code"; code: string }
  | { kind: "alreadySent"; code: string }
  | { kind: "noneAvailable" };

/**
 * assignUnusedCode, ported. Exactly one code per normalised email, forever.
 *
 * A plain helper, not a registered function: it has to run inside the same
 * transaction as the check-in that triggered it. A mutation calling
 * ctx.runMutation would split that into a subtransaction and reopen the race.
 *
 * Concurrency: both reads below are index-range reads, so they join the calling
 * transaction's read set. Two simultaneous check-ins that both see the same
 * head-of-pool code cannot both commit — Convex's OCC detects the conflict,
 * retries the loser, and on the retry it re-reads and takes the next code (or
 * sees that the email already holds one). That is the whole reason the old
 * read-modify-write-the-whole-blob lease can be deleted.
 *
 * Callers are responsible for folding the result into event.creditsUnused /
 * event.creditsAssigned in their own single patch of the singleton.
 */
export async function assignCodeFor(
  ctx: MutationCtx,
  rawEmail: string
): Promise<CreditResult> {
  const key = normalizeEmail(rawEmail);
  if (key === "") {
    // ingestWebhook skipped blank emails before calling assignUnusedCode.
    return { kind: "noneAvailable" };
  }

  const held = await ctx.db
    .query("credits")
    .withIndex("by_assignedEmail", (q) => q.eq("assignedEmail", key))
    .first();
  if (held) {
    return { code: held.code, kind: "alreadySent" };
  }

  // .first() on by_status is the old `const [next, ...rest] = unusedCodes`:
  // Convex appends _creationTime to every index, so within one status the order
  // is import order.
  const next = await ctx.db
    .query("credits")
    .withIndex("by_status", (q) => q.eq("status", "unused"))
    .first();
  if (!next) {
    return { kind: "noneAvailable" };
  }

  await ctx.db.patch("credits", next._id, {
    assignedAt: Date.now(),
    assignedEmail: key,
    // No deliveryAt yet: the old ledger set CreditEmailRecord.at when the
    // mailer claimed the row, not when the code was handed out.
    deliveryStatus: "pending",
    status: "assigned",
  });
  return { code: next.code, kind: "code" };
}

/**
 * Seeds the pool. This is the migration entry point for the Blob ledger's
 * unusedCodes[] — idempotent, so re-running it after a partial import is safe.
 *
 *   npx convex run credits:loadCodes '{"codes":["...","..."]}'
 */
export const loadCodes = internalMutation({
  args: { codes: v.array(v.string()) },
  handler: async (ctx, args) => {
    if (args.codes.length > MAX_CODES_PER_CALL) {
      throw new Error(
        `Too many codes in one call (${args.codes.length} > ${MAX_CODES_PER_CALL}). Split the import.`
      );
    }
    let added = 0;
    let skipped = 0;
    for (const raw of args.codes) {
      const code = raw.trim();
      if (code === "") {
        skipped += 1;
        continue;
      }
      // biome-ignore lint/performance/noAwaitInLoops: each code must be checked for an existing row before the next is inserted, or a duplicated code in the CSV would be imported twice.
      const existing = await ctx.db
        .query("credits")
        .withIndex("by_code", (q) => q.eq("code", code))
        .first();
      if (existing) {
        skipped += 1;
        continue;
      }
      await ctx.db.insert("credits", { code, status: "unused" });
      added += 1;
    }
    if (added > 0) {
      const event = await requireEvent(ctx);
      await ctx.db.patch("event", event._id, {
        creditsUnused: event.creditsUnused + added,
      });
    }
    return { added, skipped };
  },
  returns: v.object({ added: v.number(), skipped: v.number() }),
});

/**
 * Restores an already-assigned code from the Blob ledger's creditByEmail{}, so
 * a guest who was mailed a code before the migration is not handed a second one.
 * Idempotent: re-running leaves an existing assignment alone.
 */
export const restoreAssignment = internalMutation({
  args: {
    code: v.string(),
    deliveryAt: v.optional(v.number()),
    deliveryError: v.optional(v.string()),
    deliveryMessageId: v.optional(v.string()),
    deliveryStatus: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("sending"),
        v.literal("sent"),
        v.literal("failed"),
        v.literal("skipped")
      )
    ),
    email: v.string(),
  },
  handler: async (ctx, args) => {
    const key = normalizeEmail(args.email);
    if (key === "") {
      return "unknown-code";
    }
    const credit = await ctx.db
      .query("credits")
      .withIndex("by_code", (q) => q.eq("code", args.code.trim()))
      .first();
    if (!credit) {
      return "unknown-code";
    }
    if (credit.status === "assigned") {
      return "already-assigned";
    }
    await ctx.db.patch("credits", credit._id, {
      assignedAt: args.deliveryAt ?? Date.now(),
      assignedEmail: key,
      deliveryAt: args.deliveryAt,
      deliveryError: args.deliveryError,
      deliveryMessageId: args.deliveryMessageId,
      deliveryStatus: args.deliveryStatus ?? "pending",
      status: "assigned",
    });
    const event = await requireEvent(ctx);
    await ctx.db.patch("event", event._id, {
      creditsAssigned: event.creditsAssigned + 1,
      creditsUnused: Math.max(0, event.creditsUnused - 1),
    });
    return "restored";
  },
  returns: v.union(
    v.literal("restored"),
    v.literal("already-assigned"),
    v.literal("unknown-code")
  ),
});

async function nextWithDeliveryStatus(
  ctx: MutationCtx,
  status: "pending" | "skipped"
): Promise<Doc<"credits"> | null> {
  return await ctx.db
    .query("credits")
    .withIndex("by_deliveryStatus", (q) => q.eq("deliveryStatus", status))
    .first();
}

/**
 * The atomic claim from server/credits/delivery.ts, now a one-row transaction
 * instead of a compare-and-set against the whole Blob document. Flips the row
 * to "sending" before any mail is sent, so a second worker cannot pick it up.
 *
 * "skipped" is claimable again, matching the old delivery loop.
 */
export const claimForDelivery = internalMutation({
  args: {},
  handler: async (ctx) => {
    const credit =
      (await nextWithDeliveryStatus(ctx, "pending")) ??
      (await nextWithDeliveryStatus(ctx, "skipped"));
    if (!credit?.assignedEmail) {
      return null;
    }
    await ctx.db.patch("credits", credit._id, {
      deliveryAt: Date.now(),
      deliveryError: undefined,
      deliveryStatus: "sending",
    });
    return {
      code: credit.code,
      creditId: credit._id,
      email: credit.assignedEmail,
    };
  },
  returns: v.union(
    v.null(),
    v.object({
      code: v.string(),
      creditId: v.id("credits"),
      email: v.string(),
    })
  ),
});

/**
 * Records the outcome of a claim. deliveryAt is left alone on purpose: the old
 * CreditEmailRecord.at was the claim time and survived into sent/failed.
 */
export const recordDelivery = internalMutation({
  args: {
    creditId: v.id("credits"),
    error: v.optional(v.string()),
    messageId: v.optional(v.string()),
    status: v.union(
      v.literal("sent"),
      v.literal("failed"),
      v.literal("skipped")
    ),
  },
  handler: async (ctx, args) => {
    const credit = await ctx.db.get("credits", args.creditId);
    if (!credit) {
      throw new Error("Credit not found.");
    }
    await ctx.db.patch("credits", args.creditId, {
      deliveryError: args.error,
      deliveryMessageId: args.messageId,
      deliveryStatus: args.status,
    });
    return null;
  },
  returns: v.null(),
});

/**
 * Writeback for the redemption audit (server/credits/provider.ts's
 * classifyCreditResponse). Nothing calls this yet — the cursor.com audit loop
 * has not been ported — but it is what board.creditStatuses[code] became.
 */
export const recordRedemption = internalMutation({
  args: {
    at: v.number(),
    code: v.string(),
    detail: v.string(),
    status: v.union(
      v.literal("available"),
      v.literal("redeemed"),
      v.literal("unavailable"),
      v.literal("unknown")
    ),
  },
  handler: async (ctx, args) => {
    const credit = await ctx.db
      .query("credits")
      .withIndex("by_code", (q) => q.eq("code", args.code.trim()))
      .first();
    if (!credit) {
      return null;
    }
    const firstRedeemed =
      credit.redemption?.firstObservedRedeemedAt ??
      (args.status === "redeemed" ? args.at : undefined);
    await ctx.db.patch("credits", credit._id, {
      redemption: {
        at: args.at,
        detail: args.detail,
        firstObservedRedeemedAt: firstRedeemed,
        status: args.status,
      },
    });
    return null;
  },
  returns: v.null(),
});
