"use node";

import { createHash } from "node:crypto";
// Gmail credit delivery. DISABLED unless CREDIT_EMAIL_ENABLED is exactly "true"
// (apps/wall/server/config.ts's rule, kept verbatim) and both Gmail vars are set.
//
// Nothing schedules this. It is a manual drain while delivery is off:
//   npx convex run mail:deliverCredits
// To wire it up once delivery is enabled, either add a crons.interval entry or
// schedule it from convex/http.ts after a successful ingest.
//
// TWO THINGS TO CHECK BEFORE TRUSTING THIS (see the report):
//   1. @repo/mail/mailer opens a raw TLS socket to smtp.gmail.com:465. Convex
//      Node actions are built around fetch; outbound SMTP has not been proven
//      to work from one. If it is blocked, swap gmailTransport for an HTTP mail
//      API — the claim/record plumbing in credits.ts does not change.
//   2. The message body below is written inline. The real template lives at
//      apps/wall/emails/credits (renderCreditEmail), which is React Email and
//      was left out rather than pull a React renderer into the Convex bundle.
import { gmailTransport, smtpMailer } from "@repo/mail/mailer";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { env, internalAction } from "./_generated/server";

/** Matches the old delivery loop's 15 iterations / 35s budget. */
const MAX_SENDS = 15;
const DEADLINE_MS = 35_000;
const DEFAULT_EVENT_NAME = "Grok Bot Meetup Kuala Lumpur";

function redeemUrl(code: string): string | null {
  const template = env.CREDIT_REDEEM_URL;
  if (!template) {
    return null;
  }
  return template.replaceAll("{code}", encodeURIComponent(code));
}

function renderCreditEmail(args: { code: string; eventName: string }): {
  subject: string;
  text: string;
  html: string;
} {
  const url = redeemUrl(args.code);
  const subject = `Your ${args.eventName} credits`;
  const lines = [
    `Thanks for coming to ${args.eventName}.`,
    "",
    `Your credit code: ${args.code}`,
    ...(url ? ["", `Redeem it here: ${url}`] : []),
  ];
  const html = [
    `<p>Thanks for coming to ${args.eventName}.</p>`,
    `<p>Your credit code: <strong>${args.code}</strong></p>`,
    ...(url ? [`<p><a href="${url}">Redeem your credits</a></p>`] : []),
  ].join("\n");
  return { html, subject, text: lines.join("\n") };
}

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

      const message = renderCreditEmail({ code: claim.code, eventName });
      // A fresh transport per send: smtpMailer closes it in a finally block.
      const mailer = smtpMailer({
        from,
        transport: gmailTransport({ pass, user }),
      });
      const result = await mailer.send({
        ...message,
        idempotencyKey: `credit-${createHash("sha256").update(`${claim.email}:${claim.code}`).digest("hex")}`,
        to: claim.email,
      });

      if (result.ok) {
        sent += 1;
        await ctx.runMutation(internal.credits.recordDelivery, {
          creditId: claim.creditId,
          messageId: result.id ?? undefined,
          status: "sent",
        });
      } else {
        failed += 1;
        // The old ledger stored a fixed literal and dropped the provider text.
        // Keeping the real error: this table is internal and never reaches a
        // browser, and a silent failure at an event is unfixable.
        await ctx.runMutation(internal.credits.recordDelivery, {
          creditId: claim.creditId,
          error: result.error.slice(0, 500),
          status: "failed",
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
