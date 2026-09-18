"use node";

import { createHash } from "node:crypto";
// Gmail credit delivery, for both grant kinds: the shared redeem link a guest
// was granted, or their own code from the pool once that cap is spent.
// DISABLED unless CREDIT_EMAIL_ENABLED is exactly "true"
// (apps/wall/server/config.ts's rule, kept verbatim) and both Gmail vars are set.
//
// Nothing schedules this. It is a manual drain while delivery is off:
//   npx convex run mail:deliverCredits
// To wire it up once delivery is enabled, either add a crons.interval entry or
// schedule it from convex/http.ts after a successful ingest.
//
// ONE THING TO CHECK BEFORE TRUSTING THIS (see the report):
//   @repo/mail/mailer opens a raw TLS socket to smtp.gmail.com:465. Convex Node
//   actions are built around fetch; outbound SMTP has not been proven to work
//   from one. If it is blocked, swap gmailTransport for an HTTP mail API — the
//   claim/record plumbing in credits.ts does not change.
//
// The body is the real React Email template, apps/wall/emails/credits.tsx,
// rendered here rather than re-typed inline. It is imported from outside the
// convex directory, which Convex bundles like any other relative import, and
// React server rendering is exactly what this file's Node runtime is for.
import { gmailTransport, smtpMailer } from "@repo/mail/mailer";
import { v } from "convex/values";
import { type CreditEmailInput, renderCreditEmail } from "../emails/credits";
import { internal } from "./_generated/api";
import { env, internalAction } from "./_generated/server";

/** Matches the old delivery loop's 15 iterations / 35s budget. */
const MAX_SENDS = 15;
const DEADLINE_MS = 35_000;
const DEFAULT_EVENT_NAME = "Grok Bot Meetup Kuala Lumpur";

/** The per-code redeem URL, still built by {code} substitution as it always was. */
function redeemUrl(code: string): string | undefined {
  const template = env.CREDIT_REDEEM_URL;
  if (!template) {
    return;
  }
  return template.replaceAll("{code}", encodeURIComponent(code));
}

/**
 * The claim, as the template wants it. This is the only place the two grant
 * kinds differ in the mailer:
 *
 *   shared — the URL from the guest's own grant row, whole. No code exists, and
 *            no CREDIT_REDEEM_URL substitution applies; the provider counts the
 *            redemptions of that one link on their side.
 *   code   — the guest's unique code, plus the per-code redeem URL when
 *            CREDIT_REDEEM_URL is set. Unchanged from before the shared link.
 */
function emailInput(
  claim: { firstName: string } & (
    | { kind: "shared"; url: string }
    | { kind: "code"; code: string }
  ),
  eventName: string
): CreditEmailInput {
  if (claim.kind === "shared") {
    return { eventName, firstName: claim.firstName, redeemUrl: claim.url };
  }
  return {
    code: claim.code,
    eventName,
    firstName: claim.firstName,
    redeemUrl: redeemUrl(claim.code),
  };
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Stands in for a real grant in `preview`, and is redeemable nowhere. */
const PREVIEW_URL = "https://example.com/preview-not-redeemable";
const PREVIEW_CODE = "PREVIEW-NOT-REDEEMABLE";

/**
 * Render a grant's email without sending it:
 *
 *   npx convex run mail:preview '{"kind":"shared"}'
 *   npx convex run mail:preview '{"kind":"code"}'
 *
 * Touches no rows and sends nothing. `bun email:preview` renders the same
 * template in a local dev server; this renders it inside the deployment's own
 * bundle, which is the thing a guest will actually receive.
 */
export const preview = internalAction({
  args: {
    code: v.optional(v.string()),
    firstName: v.optional(v.string()),
    kind: v.union(v.literal("shared"), v.literal("code")),
    url: v.optional(v.string()),
  },
  handler: async (_ctx, args) => {
    const eventName = env.EVENT_NAME ?? DEFAULT_EVENT_NAME;
    const firstName = args.firstName ?? "Fawwad";
    const claim =
      args.kind === "shared"
        ? { firstName, kind: "shared" as const, url: args.url ?? PREVIEW_URL }
        : {
            code: args.code ?? PREVIEW_CODE,
            firstName,
            kind: "code" as const,
          };
    const message = await renderCreditEmail(emailInput(claim, eventName));
    return {
      html: message.html,
      subject: message.subject,
      text: message.text,
    };
  },
  returns: v.object({
    html: v.string(),
    subject: v.string(),
    text: v.string(),
  }),
});

export const deliverCredits = internalAction({
  args: {},
  handler: async (ctx) => {
    if (env.CREDIT_EMAIL_ENABLED !== "true") {
      return {
        failed: 0,
        reason: 'CREDIT_EMAIL_ENABLED is not "true".',
        sent: 0,
      };
    }
    const user = env.GMAIL_USER;
    const pass = env.GMAIL_APP_PASSWORD;
    if (!(user && pass)) {
      return {
        failed: 0,
        reason: "GMAIL_USER or GMAIL_APP_PASSWORD is unset.",
        sent: 0,
      };
    }

    const eventName = env.EVENT_NAME ?? DEFAULT_EVENT_NAME;
    const from = `${eventName} <${user}>`;
    const deadline = Date.now() + DEADLINE_MS;
    let sent = 0;
    let failed = 0;

    for (let i = 0; i < MAX_SENDS && Date.now() < deadline; i += 1) {
      // The claim flips the row to "sending" inside its own transaction, so a
      // second worker can never pick up the same credit.
      // biome-ignore lint/performance/noAwaitInLoops: each send must claim its own row before the next one runs.
      const claim = await ctx.runMutation(
        internal.credits.claimForDelivery,
        {}
      );
      if (!claim) {
        break;
      }

      // The real React Email template, rendered per claim — the row's own name,
      // and its own code or shared link.
      const message = await renderCreditEmail(emailInput(claim, eventName));
      // The code seed is unchanged from before the shared path existed, so a
      // code already sent under the old key cannot be re-sent under a new one.
      const idempotencyKey =
        claim.kind === "shared"
          ? `shared-${sha256(`${claim.email}:${claim.url}`)}`
          : `credit-${sha256(`${claim.email}:${claim.code}`)}`;
      // A fresh transport per send: smtpMailer closes it in a finally block.
      const mailer = smtpMailer({
        from,
        transport: gmailTransport({ pass, user }),
      });
      const result = await mailer.send({
        ...message,
        idempotencyKey,
        to: claim.email,
      });

      if (result.ok) {
        sent += 1;
        await ctx.runMutation(internal.credits.recordDelivery, {
          messageId: result.id ?? undefined,
          status: "sent",
          target: claim.target,
        });
      } else {
        failed += 1;
        // The old ledger stored a fixed literal and dropped the provider text.
        // Keeping the real error: this table is internal and never reaches a
        // browser, and a silent failure at an event is unfixable.
        await ctx.runMutation(internal.credits.recordDelivery, {
          error: result.error.slice(0, 500),
          status: "failed",
          target: claim.target,
        });
      }
    }

    return { failed, reason: null, sent };
  },
  returns: v.object({
    failed: v.number(),
    reason: v.union(v.string(), v.null()),
    sent: v.number(),
  }),
});
