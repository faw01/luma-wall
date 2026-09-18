// The credit pool. Replaces board.unusedCodes[] / creditByEmail{} /
// creditEmails{} / creditStatuses{}.
//
// Everything here is internal. A credit code must never be reachable from the
// browser — see board.ts for the one query the wall is allowed to call.
//
// THE POOL IS NOW THE FALLBACK, not the default: grants.ts hands out the shared
// redeem link until its cap is reached and only then calls assignCodeFor. Two
// consequences live in this file:
//
//   1. assignCodeFor is no longer called directly by checkins.ts. Call
//      grants.grantFor instead — it is the only thing that knows about both
//      kinds of grant, and calling this one directly would hand a code to a
//      guest who already holds a shared link.
//   2. claimForDelivery / recordDelivery are the outbox for BOTH kinds, so they
//      read and write the sharedGrants table as well as this one. They stayed
//      here rather than moving next to the shared grants because there is one
//      mail worker and one claim order, and because grants.ts already imports
//      assignCodeFor from this file — importing the other way would close a
//      cycle. Neither table is touched through the other module's helpers;
//      both are plain ctx.db reads.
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
  // is import order. A burned code sits in its own partition of this same
  // index, so it can never be drawn here — that is the whole reason burning is
  // a status and not a flag.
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
    // A burned code is retired for good; restoring the Blob ledger's history
    // must not resurrect one into a guest's hands.
    if (credit.status === "burned") {
      return "burned";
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
    v.literal("burned"),
    v.literal("unknown-code")
  ),
});

/** By code, or by the email currently holding it. A blank email matches
 * nothing: an unassigned row has no assignedEmail at all, not "". */
async function findCredit(
  ctx: MutationCtx,
  by: { code: string } | { email: string }
): Promise<Doc<"credits"> | null> {
  if ("code" in by) {
    const code = by.code.trim();
    if (code === "") {
      return null;
    }
    return await ctx.db
      .query("credits")
      .withIndex("by_code", (q) => q.eq("code", code))
      .first();
  }
  const key = normalizeEmail(by.email);
  if (key === "") {
    return null;
  }
  return await ctx.db
    .query("credits")
    .withIndex("by_assignedEmail", (q) => q.eq("assignedEmail", key))
    .first();
}

/** What releaseAssignment did, reported back to the operator verbatim. */
export type ReleaseResult = "released" | "burned" | "not-assigned" | "unknown";

/**
 * The missing inverse of assignCodeFor: hand a code back, or retire it.
 *
 * restoreAssignment only ever assigns, and admin:reset only ever wipes, so
 * until now an assignment made by mistake — or to a guest who never arrived —
 * could not be undone without editing rows by hand.
 *
 * `burn` is the difference between the two reasons to call this:
 *
 *   burn: false   The assignment was wrong. The code is still secret, so it
 *                 goes back into the pool for the next guest to draw.
 *   burn: true    The CODE is compromised — screenshotted, pasted, shoulder-
 *                 surfed. Recycling it would hand a leaked code to a real
 *                 attendee, so the row is retired to "burned" instead:
 *                 invisible to assignCodeFor, excluded from creditsUnused,
 *                 counted in creditsBurned, and not restorable.
 *
 * Burning is deliberately one-way. There is no un-burn mutation, because every
 * reason to burn a code is a reason not to trust it again.
 *
 * Idempotent in both directions: a second release of the same email finds
 * nothing assigned, answers "not-assigned" and changes nothing, and a second
 * burn of the same code is a no-op rather than a second decrement. "unknown" is
 * reserved for a code that is not in the pool at all — a typo, not a no-op.
 *
 * The `redemption` audit is left untouched on purpose — it is the provider's
 * observation of that code, and it stays true whatever this row's status is.
 */
export async function releaseAssignment(
  ctx: MutationCtx,
  args: { burn: boolean; by: { code: string } | { email: string } }
): Promise<ReleaseResult> {
  const { burn, by } = args;
  const credit = await findCredit(ctx, by);
  if (!credit) {
    // The two lookups fail differently. An email holding no code — never did,
    // or was released a moment ago — is the idempotent no-op the caller is
    // entitled to repeat. A code nobody can find is a typo, and saying
    // "not-assigned" to that would let an operator believe they had just
    // burned a leaked code when they had in fact mistyped it.
    return "code" in by ? "unknown" : "not-assigned";
  }
  if (credit.status === "burned") {
    // Already retired. Never walked back to "unused", whatever burn says.
    return burn ? "burned" : "not-assigned";
  }

  const event = await requireEvent(ctx);
  if (credit.status === "unused") {
    if (!burn) {
      return "not-assigned";
    }
    // The leak case where the code was never handed out at all: it is sitting
    // in the pool, and it has to come out of it.
    await ctx.db.patch("credits", credit._id, { status: "burned" });
    await ctx.db.patch("event", event._id, {
      creditsBurned: (event.creditsBurned ?? 0) + 1,
      creditsUnused: Math.max(0, event.creditsUnused - 1),
    });
    return "burned";
  }

  // Assigned. Clearing deliveryStatus outright — not setting it to "skipped" —
  // is what takes the row out of the mail queue: by_deliveryStatus only ever
  // looks for "pending" and "skipped".
  await ctx.db.patch("credits", credit._id, {
    assignedAt: undefined,
    assignedEmail: undefined,
    deliveryAt: undefined,
    deliveryError: undefined,
    deliveryMessageId: undefined,
    deliveryStatus: undefined,
    status: burn ? "burned" : "unused",
  });
  await ctx.db.patch("event", event._id, {
    creditsAssigned: Math.max(0, event.creditsAssigned - 1),
    creditsBurned: (event.creditsBurned ?? 0) + (burn ? 1 : 0),
    creditsUnused: burn ? event.creditsUnused : event.creditsUnused + 1,
  });
  return burn ? "burned" : "released";
}

async function nextWithDeliveryStatus(
  ctx: MutationCtx,
  status: "pending" | "skipped"
): Promise<Doc<"credits"> | null> {
  return await ctx.db
    .query("credits")
    .withIndex("by_deliveryStatus", (q) => q.eq("deliveryStatus", status))
    .first();
}

async function nextSharedGrant(
  ctx: MutationCtx,
  status: "pending" | "skipped"
): Promise<Doc<"sharedGrants"> | null> {
  return await ctx.db
    .query("sharedGrants")
    .withIndex("by_deliveryStatus", (q) => q.eq("deliveryStatus", status))
    .first();
}

/**
 * The guest's first name, for the email's greeting. The grant rows are keyed by
 * email, not by guest, so it is read from the arrivals at claim time — and "" is
 * a perfectly good answer: the template renders "Hey there," for a guest whose
 * check-in has since been undone.
 */
async function firstNameFor(
  ctx: MutationCtx,
  emailKey: string
): Promise<string> {
  const row = await ctx.db
    .query("checkIns")
    .withIndex("by_emailKey", (q) => q.eq("emailKey", emailKey))
    .first();
  return row?.firstName ?? "";
}

/**
 * Which row the mailer must write its outcome back to. The kind is what tells
 * recordDelivery which table to open, and it rides along with the claim so the
 * mailer never has to reconstruct it.
 */
const deliveryTarget = v.union(
  v.object({ creditId: v.id("credits"), kind: v.literal("code") }),
  v.object({ grantId: v.id("sharedGrants"), kind: v.literal("shared") })
);

/**
 * The atomic claim from server/credits/delivery.ts, now a one-row transaction
 * instead of a compare-and-set against the whole Blob document. Flips the row
 * to "sending" before any mail is sent, so a second worker cannot pick it up.
 *
 * "skipped" is claimable again, matching the old delivery loop.
 *
 * Shared grants drain first because they are the primary path — and because
 * during an event there is nothing else waiting: codes are only handed out once
 * the shared cap is spent, so the two queues barely overlap in practice.
 */
export const claimForDelivery = internalMutation({
  args: {},
  handler: async (ctx) => {
    const grant =
      (await nextSharedGrant(ctx, "pending")) ??
      (await nextSharedGrant(ctx, "skipped"));
    if (grant) {
      await ctx.db.patch("sharedGrants", grant._id, {
        deliveryAt: Date.now(),
        deliveryError: undefined,
        deliveryStatus: "sending",
      });
      return {
        email: grant.emailKey,
        firstName: await firstNameFor(ctx, grant.emailKey),
        kind: "shared" as const,
        target: { grantId: grant._id, kind: "shared" as const },
        url: grant.url,
      };
    }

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
      email: credit.assignedEmail,
      firstName: await firstNameFor(ctx, credit.assignedEmail),
      kind: "code" as const,
      target: { creditId: credit._id, kind: "code" as const },
    };
  },
  returns: v.union(
    v.null(),
    v.object({
      code: v.string(),
      email: v.string(),
      firstName: v.string(),
      kind: v.literal("code"),
      target: v.object({ creditId: v.id("credits"), kind: v.literal("code") }),
    }),
    v.object({
      email: v.string(),
      firstName: v.string(),
      kind: v.literal("shared"),
      target: v.object({
        grantId: v.id("sharedGrants"),
        kind: v.literal("shared"),
      }),
      url: v.string(),
    })
  ),
});

/**
 * Records the outcome of a claim, for either kind. deliveryAt is left alone on
 * purpose: the old CreditEmailRecord.at was the claim time and survived into
 * sent/failed.
 */
export const recordDelivery = internalMutation({
  args: {
    error: v.optional(v.string()),
    messageId: v.optional(v.string()),
    status: v.union(
      v.literal("sent"),
      v.literal("failed"),
      v.literal("skipped")
    ),
    target: deliveryTarget,
  },
  handler: async (ctx, args) => {
    const { target } = args;
    if (target.kind === "shared") {
      const grant = await ctx.db.get("sharedGrants", target.grantId);
      if (!grant) {
        throw new Error("Shared grant not found.");
      }
      await ctx.db.patch("sharedGrants", target.grantId, {
        deliveryError: args.error,
        deliveryMessageId: args.messageId,
        deliveryStatus: args.status,
      });
      return null;
    }
    const credit = await ctx.db.get("credits", target.creditId);
    if (!credit) {
      throw new Error("Credit not found.");
    }
    await ctx.db.patch("credits", target.creditId, {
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
