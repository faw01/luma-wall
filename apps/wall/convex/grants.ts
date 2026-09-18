// What a guest gets when they check in.
//
// Until now that was always one code popped from the pool. It is now the shared
// redeem link while the provider's cap holds, and a code from the pool for
// everyone after — one decision, in one helper, so the two paths cannot
// disagree about who already has what.
//
// A plain helper rather than a registered mutation, for the same reason
// credits.assignCodeFor is one: it must run inside the check-in's own
// transaction. Going through ctx.runMutation would make it a subtransaction and
// reopen the race the cap depends on being closed.
import type { MutationCtx } from "./_generated/server";
import { assignCodeFor } from "./credits";
import { requireEvent, sharedLinkState } from "./lib/event";
import { normalizeEmail } from "./lib/guests";

/**
 * One grant per normalised email, forever, of exactly one kind.
 *
 * `alreadySent` carries which kind it was, so an operator reading the logs can
 * tell a re-check-in from a fresh one without opening the tables.
 */
export type GrantResult =
  | { kind: "shared"; url: string }
  | { kind: "code"; code: string }
  | { kind: "alreadySent"; via: "shared" | "code" }
  | { kind: "noneAvailable" };

/**
 * The grant, and the whole cap mechanism.
 *
 * IDEMPOTENT, which is requirement one: both "does this email already hold a
 * grant" reads happen before any decision, so a guest who checks in, is undone
 * in Luma, and checks in again is handed back the grant they already have —
 * never a second one, and never one of each kind. A removed check-in never
 * releases its grant, matching what the credit pool has always done: a code,
 * once assigned, was never returned to unusedCodes.
 *
 * CAPPED ATOMICALLY, which is requirement two. The counter is patched in this
 * same transaction as the insert it counts, and it is re-read from the event
 * row on every call — so within one applyRoster loop the tenth guest sees the
 * ninth guest's increment, and across concurrent check-ins Convex's OCC refuses
 * to commit two transactions that both read and wrote the event row at
 * used = 149. The loser retries, re-reads 150, and falls through to a code.
 * That is why the counter lives on the singleton and not in a scan of
 * sharedGrants: a count is a read of every row, and a cap needs a write.
 */
export async function grantFor(
  ctx: MutationCtx,
  rawEmail: string
): Promise<GrantResult> {
  const key = normalizeEmail(rawEmail);
  if (key === "") {
    // Blank emails were never given a code and cannot be mailed one.
    return { kind: "noneAvailable" };
  }

  const heldShared = await ctx.db
    .query("sharedGrants")
    .withIndex("by_emailKey", (q) => q.eq("emailKey", key))
    .first();
  if (heldShared) {
    return { kind: "alreadySent", via: "shared" };
  }

  // Checked even when the shared path is live, and that is the point: a guest
  // who took a code before the link was configured (or before the cap was
  // raised) must not now also collect a link.
  const heldCode = await ctx.db
    .query("credits")
    .withIndex("by_assignedEmail", (q) => q.eq("assignedEmail", key))
    .first();
  if (heldCode) {
    return { kind: "alreadySent", via: "code" };
  }

  const event = await requireEvent(ctx);
  const link = sharedLinkState(event);
  if (link.active && link.url !== null) {
    await ctx.db.insert("sharedGrants", {
      deliveryStatus: "pending",
      emailKey: key,
      grantedAt: Date.now(),
      url: link.url,
    });
    // Eagerly, not folded into the caller's single event patch the way the
    // credit counters are: those are reporting, this one is the cap itself,
    // and a cap that is only written after the loop is not a cap.
    await ctx.db.patch("event", event._id, {
      sharedRedeemUsed: link.used + 1,
    });
    return { kind: "shared", url: link.url };
  }

  // Cap reached, link cleared, or the path switched off: the original per-code
  // path, unchanged.
  const credit = await assignCodeFor(ctx, rawEmail);
  if (credit.kind === "alreadySent") {
    // Unreachable — the heldCode read above already returned — but the pool
    // owns that answer, so it is mapped rather than assumed away.
    return { kind: "alreadySent", via: "code" };
  }
  return credit;
}
