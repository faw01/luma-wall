// Replaces the Vercel Blob JSON ledger. Four tables where there used to be one
// document: the arrivals, the credit pool, the event scalars, and the Luma
// OAuth connection.
//
// Deliberately NOT reproduced from the old ledger root: syncLease, syncRetryAt,
// nextSyncAt. Those existed because two Blob writers could interleave. Convex
// mutations are serializable transactions, so the lease has no job left to do.
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // One row per guest who is currently checked in. Replaces board.checkIns[].
  //
  // A guest whose check-in is undone in Luma loses their row (see
  // checkins.applyRoster) — the old reconcileGuests rebuilt the array from
  // scratch every sync, which had the same effect.
  checkIns: defineTable({
    checkedInAt: v.number(),
    // Raw, as Luma gave it. "" when Luma has no email for the guest.
    email: v.string(),
    // normalizeEmail(email): trimmed + lowercased. "" when email is "".
    // This is the join key to credits.assignedEmail, and the field
    // applyCheckIn's duplicate test actually compared on.
    emailKey: v.string(),
    firstName: v.string(),
    // Luma guest id. Also the persona seed the wall hashes its bot art from,
    // and the only field besides firstName the browser is ever shown.
    guestId: v.string(),
  })
    .index("by_guestId", ["guestId"])
    .index("by_emailKey", ["emailKey"])
    // Drives the wall's `recent` list and `lastGuest`, newest-first.
    .index("by_checkedInAt", ["checkedInAt"]),

  // One row per credit code. Collapses four parallel maps that were all keyed
  // by email or code: unusedCodes[], creditByEmail{}, creditEmails{},
  // creditStatuses{}.
  credits: defineTable({
    assignedAt: v.optional(v.number()),
    // Normalised email. Absent while status is "unused". This doubles as the
    // delivery address — normalizeEmail only trims and lowercases.
    assignedEmail: v.optional(v.string()),
    code: v.string(),
    // Set on claim and preserved through sent/failed, matching
    // apps/wall/server/credits/delivery.ts's handling of CreditEmailRecord.at.
    deliveryAt: v.optional(v.number()),
    deliveryError: v.optional(v.string()),
    // Provider message id on success (was CreditEmailRecord.id).
    deliveryMessageId: v.optional(v.string()),

    // Gmail delivery record — was board.creditEmails[email]. Flattened rather
    // than nested so the mail worker can find claimable rows by index instead
    // of scanning the pool: you cannot index into an optional sub-object.
    //
    // "pending" is new; it is what the old ledger expressed by having no
    // creditEmails[email] entry at all. Set the moment a code is assigned.
    // "skipped" is claimable again, matching delivery.ts.
    deliveryStatus: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("sending"),
        v.literal("sent"),
        v.literal("failed"),
        v.literal("skipped")
      )
    ),

    // Provider redemption audit — was board.creditStatuses[code]. Read by code,
    // never queried by state, so this one stays nested.
    //
    // The old CreditStatus had { latest, lastConfirmed, firstObservedRedeemedAt }.
    // `lastConfirmed` is dropped: it was always the most recent confirmed
    // observation, which is what this object holds whenever status !== "unknown".
    redemption: v.optional(
      v.object({
        at: v.number(),
        detail: v.string(),
        firstObservedRedeemedAt: v.optional(v.number()),
        status: v.union(
          v.literal("available"),
          v.literal("redeemed"),
          v.literal("unavailable"),
          v.literal("unknown")
        ),
      })
    ),
    // Explicit status rather than `assignedEmail === undefined`, so "find one
    // unused code" is a real index lookup instead of a scan.
    status: v.union(v.literal("unused"), v.literal("assigned")),
  })
    .index("by_code", ["code"])
    // .first() on this index is the "shift the head off unusedCodes[]" move:
    // inside one status, index order is _creationTime, i.e. import order.
    .index("by_status", ["status"])
    .index("by_assignedEmail", ["assignedEmail"])
    .index("by_deliveryStatus", ["deliveryStatus"]),

  // Singleton. Was the scalar fields on the ledger root, plus the denormalized
  // counters that stand in for the counting Convex has no operator for.
  //
  // Every counter here is written in the SAME mutation as the row it counts,
  // so the two can never drift; applyRoster additionally resets checkedInCount
  // to an absolute value every sync.
  event: defineTable({
    capacity: v.number(),
    checkedInCount: v.number(),
    creditsAssigned: v.number(),
    creditsUnused: v.number(),
    eventId: v.string(),
    // Heartbeat: when the current chain last claimed a hop. A chain whose
    // action was killed before it could reschedule stops beating, and the next
    // cron tick adopts the token rather than leaving the door slow until
    // liveUntil expires.
    fastPollAt: v.optional(v.number()),
    // Identity of the ONE fast chain that is allowed to be alive. Every
    // rescheduled poll carries this token back and is refused unless it still
    // matches, which is what stops the five-minute cron from forking a second
    // chain on top of a healthy one (and what makes standDown's clear of this
    // field halt a chain immediately instead of at liveUntil).
    fastPollToken: v.optional(v.string()),
    // Last poll failure, for the operator. Never leaves the backend.
    lastPollError: v.optional(v.string()),
    lastPollErrorAt: v.optional(v.number()),
    lastPrompt: v.string(),
    // Last successful full roster reconcile.
    lastSyncAt: v.optional(v.number()),

    // --- Fast-poll mode: the door dial (admin:goLive / admin:standDown) ---
    //
    // This is state rather than configuration on purpose. Convex crons are
    // fixed at deploy time, so an env var holding the interval would still
    // need a redeploy to change — which is exactly what a dial at the door
    // cannot afford. The cron stays at five minutes forever; these three
    // fields let luma:poll drive itself at 30s while someone is scanning in.
    //
    // Wall-clock deadline for fast mode. Absent means the cron is the only
    // thing polling.
    liveUntil: v.optional(v.number()),
    // Debounce stamp for the webhook-triggered reconcile. The old Next.js
    // webhook ran a full Luma sync on every delivery; this caps that at one
    // sync per WEBHOOK_RECONCILE_MS no matter how many guests arrive at once.
    reconcileClaimedAt: v.optional(v.number()),
  }),

  // Singleton. The Luma MCP OAuth client + tokens, which the MCP SDK refreshes
  // in place during normal reads. Stored as JSON strings so the SDK's own
  // OAuth shapes stay the source of truth instead of being re-modelled here
  // (and so a spec change cannot fail schema validation mid-event).
  lumaConnection: defineTable({
    clientJson: v.string(),
    tokensJson: v.string(),
    updatedAt: v.number(),
  }),
});
